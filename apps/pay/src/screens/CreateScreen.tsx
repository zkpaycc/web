import { DESTINATION_REFUSAL_CODES, type Eip155Reader } from '@zkpay/core';
import { parseExactDecimal } from '@zkpay/i18n';
import {
  NETWORKS,
  createRegistryClient,
  type Asset,
  type Network,
  type RegistryClient,
  type Snapshot,
} from '@zkpay/registry';
import { mintId, type MintedId } from '@zkpay/sdk/mint';
import {
  AddressBlock,
  Banner,
  Button,
  CopyButton,
  IdText,
  Link,
  NetworkBadge,
  PaymentQR,
  suggestedAmount,
  TextField,
} from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { bytesToHex, hexToBytes, type Hex } from 'viem';
import type { PipelineOptions } from '../pipeline.ts';
import { formatPayHref } from '../router.ts';
import {
  PAY_ADAPTERS,
  PAY_REGISTRY,
  createReaderForFamily,
  getRpcUrlsForNetwork,
} from '../rpc.ts';
import { RegisterLink } from './RegisterLink.tsx';

const CUSTOM_ASSET = 'custom';
const PREFERRED_NETWORKS = [NETWORKS.BASE, NETWORKS.BASE_SEPOLIA];
const CONTRACT_WARNING =
  'Payments sent on the wrong network to this address can be forwarded by anyone. If someone else controls this address on another network, they would receive them.';

export interface CreateScreenProps {
  readonly apiBaseUrl: string | null;
  readonly isMirrorFragment: boolean;
  readonly pipelineOptions?: PipelineOptions;
  readonly snapshotOverride?: Snapshot;
}

interface CreatedLink {
  readonly minted: MintedId;
  readonly network: Network;
  readonly registryAsset: Asset | undefined;
}

function supportedNetworks(registry: RegistryClient): {
  readonly open: readonly Network[];
  readonly closed: readonly Network[];
} {
  const supported = registry.listNetworks().filter(({ family }) => PAY_ADAPTERS.has(family));
  const active = registry.listNetworks({ status: 'active' });
  return {
    open: supported.filter((network) => active.includes(network)),
    closed: supported.filter((network) => !active.includes(network)),
  };
}

function defaultNetworkId(open: readonly Network[]): string {
  const ids = open.map(({ caip2 }) => caip2);
  return PREFERRED_NETWORKS.find((caip2) => ids.includes(caip2)) ?? ids[0] ?? '';
}

function defaultAssetId({ assets }: Snapshot, network: string): string {
  const onNetwork = assets.filter((asset) => asset.network === network);
  return (onNetwork.find(({ symbol }) => symbol === 'USDC') ?? onNetwork[0])?.id ?? CUSTOM_ASSET;
}

function findByContract(assets: readonly Asset[], address: string): Asset | undefined {
  return assets.find(({ contract }) => contract?.toLowerCase() === address.toLowerCase());
}

function parseTokenDecimals(typed: string): number {
  const decimals = Number.parseInt(typed, 10);
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
    throw new Error('Enter valid token decimals (0 to 18)');
  }
  return decimals;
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

function readerFor(
  { caip2, family }: Network,
  { readerOverride, rpcOverrideUrls }: PipelineOptions,
): unknown {
  const [rpcUrl] = getRpcUrlsForNetwork(caip2, rpcOverrideUrls);
  return readerOverride ?? (rpcUrl !== undefined ? createReaderForFamily(family, rpcUrl) : undefined);
}

/** Throws when the address can't receive the money, and when nobody could check it. */
async function checkDestination(
  network: Network,
  typed: string,
  reader: unknown,
): Promise<Uint8Array> {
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
  return address;
}

/** Only decides whether to show a warning, so a failed read counts as no. */
async function isEvmContract({ family }: Network, address: Uint8Array, reader: unknown): Promise<boolean> {
  if (family !== 'eip155') return false;
  try {
    return (await (reader as Eip155Reader).getCode(bytesToHex(address))).length > 0;
  } catch {
    return false;
  }
}

export function CreateScreen({
  apiBaseUrl,
  isMirrorFragment,
  pipelineOptions = {},
  snapshotOverride,
}: CreateScreenProps): ReactElement {
  const registry =
    snapshotOverride === undefined ? PAY_REGISTRY : createRegistryClient(snapshotOverride);
  const snapshot = registry.getSnapshot();
  const { open, closed } = supportedNetworks(registry);

  const [caip2, setCaip2] = useState(() => defaultNetworkId(open));
  const [assetId, setAssetId] = useState(() => defaultAssetId(snapshot, caip2));
  const [destination, setDestination] = useState('');
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  const [customTokenDecimals, setCustomTokenDecimals] = useState('6');
  const [typedAmount, setTypedAmount] = useState<string>();
  const [created, setCreated] = useState<CreatedLink | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const network = open.find((candidate) => candidate.caip2 === caip2);
  const assets = snapshot.assets.filter((candidate) => candidate.network === caip2);
  const chosenAsset = assets.find(({ id }) => id === assetId);
  const amount = typedAmount ?? suggestedAmount(chosenAsset?.symbol);

  const createLink = async (): Promise<CreatedLink> => {
    if (network === undefined) throw new Error(`Unknown network ${caip2}`);
    const reader = readerFor(network, pipelineOptions);
    const address = await checkDestination(network, destination.trim(), reader);
    setWarning((await isEvmContract(network, address, reader)) ? CONTRACT_WARNING : null);

    const tokenAddress = customTokenAddress.trim();
    const registryAsset = chosenAsset ?? findByContract(assets, tokenAddress);
    const decimals = registryAsset?.decimals ?? parseTokenDecimals(customTokenDecimals);
    const askedAmount = amount.trim();
    const minted = await mintId(
      {
        network: caip2,
        asset: registryAsset?.id ?? { address: tokenAddress, decimals },
        ...(askedAmount.length > 0 ? { amount: parseExactDecimal(askedAmount, decimals) } : {}),
      },
      { destination: address, snapshot },
    );
    return { minted, network, registryAsset };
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
                setAssetId(defaultAssetId(snapshot, e.target.value));
              }}
            >
              {open.map((n) => (
                <option key={n.caip2} value={n.caip2}>
                  {n.testnet ? `${n.name} (test network)` : n.name}
                </option>
              ))}
              {closed.length > 0 ? (
                <optgroup label="Not open" disabled>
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

        {chosenAsset === undefined ? (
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
          label="Amount (leave it empty to take any amount, any number of times)"
          kind="amount"
          value={amount}
          onChange={setTypedAmount}
          hint="The contract pays zkpay a 0.5% fee when it forwards the money, rounded up to the token's smallest unit. The rest goes straight to your address."
        />

        {network?.family === 'eip155' && chosenAsset?.standard === 'native' ? (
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
          fetchFn={pipelineOptions.fetchFn ?? globalThis.fetch}
          isMirrorFragment={isMirrorFragment}
        />
      ) : null}
    </div>
  );
}

function CreatedLinkCard({
  link: { minted, network, registryAsset },
  apiBaseUrl,
  fetchFn,
  isMirrorFragment,
}: {
  readonly link: CreatedLink;
  readonly apiBaseUrl: string | null;
  readonly fetchFn: typeof fetch;
  readonly isMirrorFragment: boolean;
}): ReactElement {
  const checkoutHref = formatPayHref(`/p/${minted.id}`, undefined, isMirrorFragment);
  const recordPath = `/x/${minted.id}`;
  const forwardHref = formatPayHref(recordPath, { area: 'forward' }, isMirrorFragment);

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

      {apiBaseUrl !== null && registryAsset !== undefined ? (
        <RegisterLink
          minted={minted}
          asset={registryAsset}
          forwardHref={forwardHref}
          apiBaseUrl={apiBaseUrl}
          fetchFn={fetchFn}
        />
      ) : (
        <p className="zk-p">
          The money from this link is not forwarded automatically. When it arrives,{' '}
          <Link href={forwardHref} external>
            forward it yourself in the explorer
          </Link>
          . It can only go to your address.
        </p>
      )}

      <div className="zk-row">
        <CopyButton
          value={new URL(checkoutHref, location.href).href}
          label="Copy checkout link"
          variant="primary"
        />
        <Link href={checkoutHref} external>
          Open checkout preview
        </Link>
        <Link href={formatPayHref(recordPath, undefined, isMirrorFragment)} external>
          Open explorer record
        </Link>
      </div>

      <PaymentQR
        request={minted.checkoutUrl.toUpperCase()}
        kind="uri"
        fallbackAddress={minted.deposit.address}
        caption="The checkout link as a QR code, to show or to print"
        networkName={network.name}
      />

      <IdText id={minted.id} />
    </section>
  );
}
