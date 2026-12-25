import { DESTINATION_REFUSAL_CODES } from '@zkpay/core';
import { formatExactDecimal, parseExactDecimal } from '@zkpay/i18n';
import type { Asset, Network, Snapshot } from '@zkpay/registry';
import { mintId, type AssetInput, type MintedId } from '@zkpay/sdk/mint';
import {
  AddressBlock,
  Banner,
  Button,
  CopyButton,
  IdText,
  Link,
  NetworkBadge,
  PaymentQR,
  TextField,
} from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { hexToBytes, type Hex } from 'viem';
import { formatPayHref } from '../router.ts';
import {
  PAY_ADAPTERS,
  PAY_REGISTRY,
  createReaderForFamily,
  getRpcUrlsForNetwork,
} from '../rpc.ts';
import { RegisterLink } from './RegisterLink.tsx';

const CUSTOM_ASSET = 'custom';
const LAUNCH_FAMILIES = ['eip155', 'solana', 'sui'];
const PREFERRED_NETWORKS = ['eip155:8453', 'eip155:84532'];

export interface CreateScreenProps {
  readonly apiBaseUrl: string | null;
  readonly isMirrorFragment: boolean;
  readonly onNavigate: (href: string) => void;
  readonly fetchFn?: typeof fetch;
  readonly readerOverride?: unknown;
  readonly rpcOverrideUrls?: readonly string[];
  readonly snapshotOverride?: Snapshot;
}

interface CreatedLink {
  readonly minted: MintedId;
  readonly network: Network;
  /** Undefined for a token that is not in the registry. */
  readonly asset: Asset | undefined;
}

function launchNetworks({ networks, schemeDeployments }: Snapshot): {
  readonly open: readonly Network[];
  readonly closed: readonly Network[];
} {
  const active = new Set(
    schemeDeployments.filter(({ status }) => status === 'active').map(({ caip2 }) => caip2),
  );
  const launch = networks.filter(({ family }) => LAUNCH_FAMILIES.includes(family));
  return {
    open: launch.filter(({ caip2 }) => active.has(caip2)),
    closed: launch.filter(({ caip2 }) => !active.has(caip2)),
  };
}

function firstNetwork(snapshot: Snapshot): string {
  const open = launchNetworks(snapshot).open.map(({ caip2 }) => caip2);
  return PREFERRED_NETWORKS.find((caip2) => open.includes(caip2)) ?? open[0] ?? '';
}

function firstAsset({ assets }: Snapshot, network: string): string {
  const onNetwork = assets.filter((asset) => asset.network === network);
  return (onNetwork.find(({ symbol }) => symbol === 'USDC') ?? onNetwork[0])?.id ?? CUSTOM_ASSET;
}

function formatMinimum({ sweepThreshold, decimals, symbol }: Asset): string {
  return `${formatExactDecimal(BigInt(sweepThreshold), decimals, 2)} ${symbol}`;
}

function formatDestinationRefusal(code: string, family: string): string {
  if (code === DESTINATION_REFUSAL_CODES.eip155.rejectsNative) {
    return `Destination refused (${code}): this contract address rejected a 1-wei native transfer probe.`;
  }
  if (code === DESTINATION_REFUSAL_CODES.solana.executable) {
    return `Destination refused (${code}): this is a Solana program, not a wallet address.`;
  }
  if (code === DESTINATION_REFUSAL_CODES.solana.tokenAccount) {
    return `Destination refused (${code}): use your Solana wallet owner address, not a token account (ATA).`;
  }
  if (code === DESTINATION_REFUSAL_CODES.solana.programOwned) {
    return `Destination refused (${code}): this address belongs to a program, not to a wallet. Enter your wallet address instead.`;
  }
  if (code === DESTINATION_REFUSAL_CODES.sui.isObject) {
    return `Destination refused (${code}): this Sui ID belongs to an existing on-chain object, not a wallet address.`;
  }
  return `Destination refused on ${family} (${code}).`;
}

/** Resolves to a warning about the address, or to null. Throws when the address cannot be used. */
async function checkDestination(
  network: Network,
  typed: string,
  readerFor: (network: Network) => unknown,
): Promise<string | null> {
  const adapter = PAY_ADAPTERS.getByFamily(network.family);
  if (adapter === undefined) {
    throw new Error(`Unsupported family ${network.family}`);
  }
  if (typed.length === 0) {
    throw new Error('Enter your address.');
  }

  let address: Uint8Array;
  try {
    address = adapter.parseAddress(typed);
  } catch (err: unknown) {
    throw new Error(
      err instanceof Error
        ? `Invalid ${network.family} destination address: ${err.message}`
        : `Invalid ${network.family} destination address`,
      { cause: err },
    );
  }
  if (address.every((byte) => byte === 0)) {
    throw new Error(
      'Destination refused (destination_zero_address): nobody controls the zero address, so the money would be lost.',
    );
  }

  const reader = readerFor(network);
  if (reader === undefined) {
    throw new Error(
      `Destination could not be verified on ${network.name} (no RPC configured). No link was created.`,
    );
  }
  const networkRef = hexToBytes(network.networkRef as Hex);
  const check = await adapter.checkDestination(address, networkRef, reader);
  if (check.status === 'refused') {
    throw new Error(formatDestinationRefusal(check.code, network.family));
  }
  if (check.status === 'unchecked') {
    throw new Error(
      `Destination could not be verified against ${network.name} RPC (${check.reason}). No link was created.`,
    );
  }

  return network.family === 'eip155' && (await hasCode(reader, adapter.formatAddress(address, networkRef)))
    ? 'Payments sent on the wrong network to this address can be forwarded by anyone. If someone else controls this address on another network, they would receive them.'
    : null;
}

/** Only decides whether to show a warning, so a failed read counts as no code. */
async function hasCode(reader: unknown, address: string): Promise<boolean> {
  const { getCode } = reader as { getCode?: (address: string) => Promise<Uint8Array> };
  if (typeof getCode !== 'function') return false;
  try {
    return (await getCode.call(reader, address)).length > 0;
  } catch {
    return false;
  }
}

export function CreateScreen({
  apiBaseUrl,
  isMirrorFragment,
  onNavigate,
  fetchFn = globalThis.fetch,
  readerOverride,
  rpcOverrideUrls,
  snapshotOverride,
}: CreateScreenProps): ReactElement {
  const snapshot = snapshotOverride ?? PAY_REGISTRY.getSnapshot();
  const { open, closed } = launchNetworks(snapshot);

  const [caip2, setCaip2] = useState(() => firstNetwork(snapshot));
  const [assetId, setAssetId] = useState(() => firstAsset(snapshot, caip2));
  const [destination, setDestination] = useState('');
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  const [customTokenDecimals, setCustomTokenDecimals] = useState('6');
  const [amount, setAmount] = useState('25.00');
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const network = open.find((candidate) => candidate.caip2 === caip2);
  const assets = snapshot.assets.filter((candidate) => candidate.network === caip2);
  const asset = assets.find(({ id }) => id === assetId);

  const readerFor = ({ caip2: id, family }: Network): unknown => {
    const [rpcUrl] = getRpcUrlsForNetwork(id, rpcOverrideUrls);
    return readerOverride ?? (rpcUrl !== undefined ? createReaderForFamily(family, rpcUrl) : undefined);
  };

  const chooseAsset = (): { readonly input: AssetInput; readonly decimals: number } => {
    if (asset !== undefined) return { input: asset.id, decimals: asset.decimals };
    const decimals = Number.parseInt(customTokenDecimals, 10);
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
      throw new Error('Enter valid token decimals (0 to 18)');
    }
    return { input: { address: customTokenAddress.trim(), decimals }, decimals };
  };

  const createLink = async (): Promise<CreatedLink> => {
    if (network === undefined) throw new Error(`Unknown network ${caip2}`);
    setWarning(await checkDestination(network, destination.trim(), readerFor));
    const { input, decimals } = chooseAsset();
    const typedAmount = amount.trim();
    const minted = await mintId(
      {
        network: caip2,
        asset: input,
        ...(typedAmount.length > 0 ? { amount: parseExactDecimal(typedAmount, decimals) } : {}),
      },
      { destination: destination.trim(), snapshot },
    );
    return { minted, network, asset };
  };

  const handleCreate = async (): Promise<void> => {
    setError(null);
    setWarning(null);
    setCreated(null);
    setCreating(true);
    try {
      setCreated(await createLink());
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="zk-stack zk-stack--lg">
      <section className="zk-card zk-card--elevated zk-stack">
        <div className="zk-stack zk-stack--xs">
          <h1>Create a payment link</h1>
          <p className="zk-field__hint">
            Your browser creates the payment id, so you need no account.
          </p>
        </div>

        <div className="zk-grid-2">
          <div className="zk-field">
            <label className="zk-field__label" htmlFor="create-network">
              Network
            </label>
            <select
              id="create-network"
              className="zk-field__input"
              value={caip2}
              onChange={(e) => {
                setCaip2(e.target.value);
                setAssetId(firstAsset(snapshot, e.target.value));
              }}
            >
              {open.map((n) => (
                <option key={n.caip2} value={n.caip2}>
                  {n.testnet ? `${n.name} (test network)` : n.name}
                </option>
              ))}
              {closed.length > 0 ? (
                <optgroup label="Not open yet" disabled>
                  {closed.map((n) => (
                    <option key={n.caip2} value={n.caip2}>
                      {n.name}
                    </option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>

          <div className="zk-field">
            <label className="zk-field__label" htmlFor="create-asset">
              Asset
            </label>
            <select
              id="create-asset"
              className="zk-field__input"
              value={assetId}
              onChange={(e) => {
                setAssetId(e.target.value);
              }}
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.symbol}
                </option>
              ))}
              <option value={CUSTOM_ASSET}>Another token, by its address</option>
            </select>
          </div>
        </div>

        {asset === undefined ? (
          <div className="zk-grid-2">
            <TextField
              label="Token address (contract, mint or coin type)"
              kind="address"
              value={customTokenAddress}
              onChange={setCustomTokenAddress}
              placeholder="0x..."
            />
            <TextField
              label="Token decimals"
              kind="amount"
              value={customTokenDecimals}
              onChange={setCustomTokenDecimals}
              placeholder="6"
            />
          </div>
        ) : null}

        <TextField
          label="Your address"
          kind="address"
          value={destination}
          onChange={setDestination}
          placeholder={
            network?.family === 'solana'
              ? 'Solana wallet address...'
              : network?.family === 'sui'
                ? '0x... (64-hex Sui address)'
                : '0x...'
          }
          hint="Money sent to this payment link can only go to this address. Use your own wallet or multisig, one that you control on this network."
        />

        <TextField
          label="Amount (leave it empty to take any amount)"
          kind="amount"
          value={amount}
          onChange={setAmount}
          placeholder="25.00"
          hint="The contract pays zkpay a 0.5% fee when it forwards the money, rounded up to the token's smallest unit. The rest goes straight to your address."
        />

        {network?.family === 'eip155' && asset?.standard === 'native' ? (
          <p className="zk-field__hint">
            A few services send native coin with too little gas. If a payer&apos;s exchange
            withdrawal fails, the money stays with their exchange.
          </p>
        ) : null}

        <Button
          variant="primary"
          fullWidth
          busy={creating}
          onClick={() => {
            void handleCreate();
          }}
        >
          Create payment link
        </Button>

        {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
        {warning !== null ? <Banner tone="warning" icon="alert">{warning}</Banner> : null}
      </section>

      {created !== null ? (
        <CreatedLinkCard
          link={created}
          apiBaseUrl={apiBaseUrl}
          fetchFn={fetchFn}
          isMirrorFragment={isMirrorFragment}
          onNavigate={onNavigate}
        />
      ) : null}
    </div>
  );
}

function CreatedLinkCard({
  link: { minted, network, asset },
  apiBaseUrl,
  fetchFn,
  isMirrorFragment,
  onNavigate,
}: {
  readonly link: CreatedLink;
  readonly apiBaseUrl: string | null;
  readonly fetchFn: typeof fetch;
  readonly isMirrorFragment: boolean;
  readonly onNavigate: (href: string) => void;
}): ReactElement {
  const checkoutPath = formatPayHref(`/p/${minted.id}`, undefined, isMirrorFragment);
  const recordPath = formatPayHref(`/x/${minted.id}`, undefined, isMirrorFragment);

  return (
    <section className="zk-card zk-card--elevated zk-stack">
      <div className="zk-row zk-row--between">
        <h2>Payment link ready</h2>
        <NetworkBadge networkName={network.name} testnet={network.testnet} />
      </div>

      <AddressBlock
        address={minted.deposit.address}
        networkName={network.name}
        caseSensitive={network.family === 'solana'}
        variant="checked"
      />

      <div className="zk-row">
        <CopyButton
          value={`${location.origin}${checkoutPath}`}
          label="Copy checkout link"
          variant="primary"
        />
        <Button
          variant="secondary"
          onClick={() => {
            onNavigate(checkoutPath);
          }}
        >
          Open checkout preview
        </Button>
        <Link
          href={recordPath}
          onClick={() => {
            onNavigate(recordPath);
          }}
        >
          Open explorer record
        </Link>
      </div>

      {apiBaseUrl !== null && asset !== undefined ? (
        <RegisterLink
          minted={minted}
          minimum={formatMinimum(asset)}
          apiBaseUrl={apiBaseUrl}
          fetchFn={fetchFn}
        />
      ) : (
        <p className="zk-p">
          Our bot doesn&apos;t forward the money from this link. When it arrives, forward it yourself
          in the explorer. It can only go to your address.
        </p>
      )}

      <PaymentQR
        request={`HTTPS://PAY.ZKPAY.CC/P/${minted.id.toUpperCase()}`}
        kind="uri"
        fallbackAddress={minted.deposit.address}
        caption="The checkout link as a QR code, to show or to print"
        networkName={network.name}
      />

      <IdText id={minted.id} />
    </section>
  );
}
