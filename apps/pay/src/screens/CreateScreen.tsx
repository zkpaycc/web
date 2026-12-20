import { mintId, type AssetInput, type MintedId } from '@zkpay/sdk';
import {
  AddressBlock,
  Banner,
  Button,
  CopyButton,
  IdText,
  Link,
  PaymentQR,
  TextField,
} from '@zkpay/ui';
import { useMemo, useState, type ReactElement } from 'react';
import { formatPayHref } from '../router.ts';
import { PAY_REGISTRY } from '../rpc.ts';

export interface CreateScreenProps {
  readonly isMirrorFragment: boolean;
  readonly onNavigate: (href: string) => void;
}

/**
 * Offline public Create tool (`/new`, `EXP-03`, `D-174`):
 * mints v2 payment IDs 100% locally in the browser using `@zkpay/sdk` `mintId` (byte-identical to
 * Node SDK), supporting both official launch assets (native + USDC + USDT) and permissionless custom tokens.
 */
export function CreateScreen({ isMirrorFragment, onNavigate }: CreateScreenProps): ReactElement {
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
  const [error, setError] = useState<string | null>(null);

  const selectedNetwork = PAY_REGISTRY.getNetwork(network);
  const officialAssets = useMemo(() => {
    const snap = PAY_REGISTRY.getSnapshot();
    return snap.assets.filter((a) => a.network === network);
  }, [network]);

  const handleMint = async (): Promise<void> => {
    setError(null);
    setMinted(null);
    try {
      let assetInput: AssetInput;
      if (assetChoice === 'custom') {
        const decimals = Number.parseInt(customTokenDecimals, 10);
        if (!Number.isInteger(decimals) || decimals < 0 || decimals > 18) {
          throw new Error('Enter valid token decimals (0–18)');
        }
        assetInput = {
          address: customTokenAddress.trim(),
          decimals,
        };
      } else if (assetChoice === 'native') {
        const native = officialAssets.find((a) => a.standard === 'native');
        assetInput = native?.id ?? 'native';
      } else {
        assetInput = assetChoice;
      }

      const trimmedAmount = amount.trim();
      const result = await mintId(
        {
          network,
          asset: assetInput,
          ...(trimmedAmount.length > 0 ? { amount: trimmedAmount } : {}),
        },
        {
          destination: destination.trim(),
        },
      );
      setMinted(result);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const checkoutPath = minted !== null ? formatPayHref(`/p/${minted.id}`, undefined, isMirrorFragment) : '';
  const checkoutFullUrl =
    minted !== null
      ? `${typeof location !== 'undefined' ? location.origin : 'https://pay.zkpay.cc'}${checkoutPath}`
      : '';
  const printedQrUrl = minted !== null ? `HTTPS://PAY.ZKPAY.CC/P/${minted.id.toUpperCase()}` : '';

  return (
    <section className="zk-card zk-stack">
      <h1>Create a payment link (offline, no account)</h1>
      <p className="zk-field__hint">
        Minted strictly in your browser using the immutable zkpay protocol. Works for official
        assets (native coin, USDC, USDT) and any custom token permissionlessly.
      </p>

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

      <TextField
        label="Your payout destination address"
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

      {assetChoice === 'custom' ? (
        <div className="zk-row">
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
        label="Amount (leave empty for reusable / open amount)"
        kind="amount"
        value={amount}
        onChange={setAmount}
        placeholder="25.00"
      />

      <Button
        variant="primary"
        onClick={() => {
          void handleMint();
        }}
      >
        Mint payment link locally
      </Button>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}

      {minted !== null ? (
        <div className="zk-card zk-stack">
          <h2>Payment link ready</h2>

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
        </div>
      ) : null}
    </section>
  );
}
