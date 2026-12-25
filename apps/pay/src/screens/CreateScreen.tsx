import { DESTINATION_REFUSAL_CODES } from '@zkpay/core';
import { parseExactDecimal } from '@zkpay/i18n';
import type { Snapshot } from '@zkpay/registry';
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
import { useMemo, useState, type ReactElement } from 'react';
import { formatPayHref } from '../router.ts';
import {
  PAY_ADAPTERS,
  PAY_REGISTRY,
  createReaderForFamily,
  getRpcUrlsForNetwork,
} from '../rpc.ts';

export interface CreateScreenProps {
  readonly isMirrorFragment: boolean;
  readonly onNavigate: (href: string) => void;
  readonly readerOverride?: unknown;
  readonly rpcOverrideUrls?: readonly string[];
  readonly snapshotOverride?: Snapshot;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/^0x/i, '');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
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

export function CreateScreen({
  isMirrorFragment,
  onNavigate,
  readerOverride,
  rpcOverrideUrls,
  snapshotOverride,
}: CreateScreenProps): ReactElement {
  const launchNetworks = useMemo(
    () =>
      PAY_REGISTRY.listNetworks().filter(
        (n) => n.family === 'eip155' || n.family === 'solana' || n.family === 'sui',
      ),
    [],
  );

  const [network, setNetwork] = useState('eip155:8453');
  const [destination, setDestination] = useState('');
  const [assetChoice, setAssetChoice] = useState<string>('native');
  const [customTokenAddress, setCustomTokenAddress] = useState('');
  const [customTokenDecimals, setCustomTokenDecimals] = useState('6');
  const [amount, setAmount] = useState('25.00');
  const [minted, setMinted] = useState<MintedId | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [destWarning, setDestWarning] = useState<string | null>(null);

  const selectedNetwork = PAY_REGISTRY.getNetwork(network);
  const officialAssets = useMemo(() => {
    const snap = snapshotOverride ?? PAY_REGISTRY.getSnapshot();
    return snap.assets.filter((a) => a.network === network);
  }, [network, snapshotOverride]);

  const chooseAsset = (): { readonly asset: AssetInput; readonly decimals: number } => {
    if (assetChoice === 'custom') {
      const decimals = Number.parseInt(customTokenDecimals, 10);
      if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
        throw new Error('Enter valid token decimals (0 to 18)');
      }
      return { asset: { address: customTokenAddress.trim(), decimals }, decimals };
    }
    const official = officialAssets.find((a) =>
      assetChoice === 'native' ? a.standard === 'native' : a.symbol === assetChoice || a.id === assetChoice,
    );
    if (official === undefined) {
      throw new Error(`Unknown asset "${assetChoice}" on ${network}.`);
    }
    return { asset: official.id, decimals: official.decimals };
  };

  const handleMint = async (): Promise<void> => {
    setError(null);
    setDestWarning(null);
    setMinted(null);
    setChecking(true);
    try {
      const net = selectedNetwork;
      if (net === undefined) {
        throw new Error(`Unknown network ${network}`);
      }
      const adapter = PAY_ADAPTERS.getByFamily(net.family);
      if (adapter === undefined) {
        throw new Error(`Unsupported family ${net.family}`);
      }

      const trimmedDest = destination.trim();
      if (trimmedDest.length === 0) {
        throw new Error('Enter your address.');
      }

      let destBytes: Uint8Array;
      try {
        destBytes = adapter.parseAddress(trimmedDest);
      } catch (err: unknown) {
        throw new Error(
          err instanceof Error
            ? `Invalid ${net.family} destination address: ${err.message}`
            : `Invalid ${net.family} destination address`,
          { cause: err },
        );
      }

      if (destBytes.every((b) => b === 0)) {
        throw new Error(
          'Destination refused (destination_zero_address): nobody controls the zero address, so the money would be lost.',
        );
      }

      const rpcUrls = getRpcUrlsForNetwork(network, rpcOverrideUrls);
      const reader =
        readerOverride ??
        (rpcUrls[0] !== undefined ? createReaderForFamily(net.family, rpcUrls[0]) : undefined);
      if (reader === undefined) {
        throw new Error(
          `Destination could not be verified on ${net.name} (no RPC configured). Nothing was minted.`,
        );
      }

      const networkRefBytes = hexToBytes(net.networkRef);
      const destCheck = await adapter.checkDestination(destBytes, networkRefBytes, reader);
      if (destCheck.status === 'refused') {
        throw new Error(formatDestinationRefusal(destCheck.code, net.family));
      }
      if (destCheck.status === 'unchecked') {
        throw new Error(
          `Destination could not be verified against ${net.name} RPC (${destCheck.reason}). Nothing was minted.`,
        );
      }

      if (net.family === 'eip155') {
        const evmReader = reader as { getCode?: (addr: string) => Promise<Uint8Array> };
        if (typeof evmReader.getCode === 'function') {
          try {
            const code = await evmReader.getCode(adapter.formatAddress(destBytes, networkRefBytes));
            if (code.length > 0) {
              setDestWarning(
                'Payments sent on the wrong network to this address can be forwarded by anyone. If someone else controls this address on another network, they would receive them.',
              );
            }
          } catch {
            // Non-fatal advisory check
          }
        }
      }

      const { asset, decimals } = chooseAsset();
      const trimmedAmount = amount.trim();
      const result = await mintId(
        {
          network,
          asset,
          ...(trimmedAmount.length > 0 ? { amount: parseExactDecimal(trimmedAmount, decimals) } : {}),
        },
        {
          destination: trimmedDest,
          ...(snapshotOverride !== undefined ? { snapshot: snapshotOverride } : {}),
        },
      );
      setMinted(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setChecking(false);
    }
  };

  const checkoutPath =
    minted !== null ? formatPayHref(`/p/${minted.id}`, undefined, isMirrorFragment) : '';
  const checkoutFullUrl =
    minted !== null
      ? `${typeof location !== 'undefined' ? location.origin : 'https://pay.zkpay.cc'}${checkoutPath}`
      : '';
  const printedQrUrl = minted !== null ? `HTTPS://PAY.ZKPAY.CC/P/${minted.id.toUpperCase()}` : '';

  return (
    <div className="zk-stack zk-stack--lg">
      <section className="zk-card zk-card--elevated zk-stack">
        <div className="zk-stack zk-stack--xs">
          <h1>Create a payment link</h1>
          <p className="zk-field__hint">
            Your browser creates the payment id, so you need no account. Our bot doesn&apos;t know
            about a link made here, so you forward the money yourself in the explorer.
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
              value={network}
              onChange={(e) => {
                setNetwork(e.target.value);
                setAssetChoice('native');
              }}
            >
              {launchNetworks.map((n) => (
                <option key={n.caip2} value={n.caip2}>
                  {n.name} ({n.caip2}){n.testnet ? ' [TESTNET]' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="zk-field">
            <label className="zk-field__label" htmlFor="create-asset">
              Asset
            </label>
            <select
              id="create-asset"
              className="zk-field__input"
              value={assetChoice}
              onChange={(e) => {
                setAssetChoice(e.target.value);
              }}
            >
              {officialAssets.map((a) => (
                <option key={a.id} value={a.standard === 'native' ? 'native' : a.id}>
                  {a.symbol} ({a.standard})
                </option>
              ))}
              <option value="custom">Custom token contract / mint (permissionless)</option>
            </select>
          </div>
        </div>

        {assetChoice === 'custom' ? (
          <div className="zk-grid-2">
            <TextField
              label="Custom token contract / mint / coin type"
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
            selectedNetwork?.family === 'solana'
              ? 'Solana wallet address...'
              : selectedNetwork?.family === 'sui'
                ? '0x... (64-hex Sui address)'
                : '0x...'
          }
          hint="Funds sent to this payment link can only ever move to this address. Use a self-custody wallet or multisig you control on this network."
        />

        <TextField
          label="Amount (leave empty for reusable / open amount)"
          kind="amount"
          value={amount}
          onChange={setAmount}
          placeholder="25.00"
          hint="The contract pays zkpay a 0.5% fee when it forwards the money, rounded up to the token's smallest unit. The rest goes straight to your address."
        />

        {selectedNetwork?.family === 'eip155' && assetChoice === 'native' ? (
          <p className="zk-field__hint">
            A few services send native coin with too little gas. If a payer&apos;s exchange
            withdrawal fails, the money stays with their exchange.
          </p>
        ) : null}

        <Button
          variant="primary"
          fullWidth
          busy={checking}
          onClick={() => {
            void handleMint();
          }}
        >
          Mint payment link locally
        </Button>

        {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
        {destWarning !== null ? <Banner tone="warning" icon="alert">{destWarning}</Banner> : null}
      </section>

      {minted !== null ? (
        <section className="zk-card zk-card--elevated zk-stack">
          <div className="zk-row zk-row--between">
            <h2>Payment link ready</h2>
            {selectedNetwork !== undefined ? (
              <NetworkBadge
                networkName={selectedNetwork.name}
                testnet={selectedNetwork.testnet}
              />
            ) : null}
          </div>

          <AddressBlock
            address={minted.deposit.address}
            networkName={selectedNetwork?.name ?? network}
            caseSensitive={selectedNetwork?.family === 'solana'}
            variant="checked"
          />

          <div className="zk-row">
            <CopyButton value={checkoutFullUrl} label="Copy checkout link" variant="primary" />
            <Button
              variant="secondary"
              onClick={() => {
                onNavigate(checkoutPath);
              }}
            >
              Open checkout preview
            </Button>
            <Link
              href={formatPayHref(`/x/${minted.id}`, undefined, isMirrorFragment)}
              onClick={() => {
                onNavigate(formatPayHref(`/x/${minted.id}`, undefined, isMirrorFragment));
              }}
            >
              Open explorer record
            </Link>
          </div>

          <PaymentQR
            request={printedQrUrl}
            kind="uri"
            fallbackAddress={minted.deposit.address}
            caption="Printable checkout link QR (uppercase alphanumeric mode)"
            networkName={selectedNetwork?.name ?? network}
          />

          <IdText id={minted.id} />
        </section>
      ) : null}
    </div>
  );
}
