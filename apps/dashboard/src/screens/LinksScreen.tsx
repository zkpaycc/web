import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId, parseAmount, type MintedId, type Order } from '@zkpay/sdk';
import {
  Banner,
  Button,
  CopyButton,
  Disclosure,
  IdText,
  PaymentQR,
  RadioGroup,
  TextField,
} from '@zkpay/ui';
import { useEffect, useState, type ReactElement } from 'react';
import {
  DashboardApiClient,
  type DestinationRecord,
  type MerchantProfile,
} from '../api-client.ts';
import {
  assertRegistered,
  verifyDestinationOwnerProof,
} from '../verification.ts';

export type LinkFormKind = 'single' | 'reusable' | 'per_customer';

export interface LinksScreenProps {
  readonly api: DashboardApiClient;
  readonly merchant: MerchantProfile;
  readonly destinations: readonly DestinationRecord[];
  readonly testMode: boolean;
  readonly payHost: string;
  readonly createMode: boolean;
  readonly snapshotOverride?: Snapshot;
  readonly onNavigate: (path: string) => void;
}

/**
 * Links & Invoices (`DASH-04`, `D-172`):
 * 3 consolidated forms (One-time with optional Fiat & collapsible Invoice details, Reusable/Sticker,
 * Per-customer with `customer:<ref>` lookup). Verifies the owner wallet's cryptographic signature
 * on active destinations locally before minting in the browser and asserts every API response byte-for-byte.
 */
export function LinksScreen({
  api,
  merchant,
  destinations,
  testMode,
  payHost,
  createMode,
  snapshotOverride,
  onNavigate,
}: LinksScreenProps): ReactElement {
  const [orders, setOrders] = useState<readonly Order[]>([]);
  const [kind, setKind] = useState<LinkFormKind>('single');
  const [network, setNetwork] = useState(testMode ? 'eip155:84532' : 'eip155:8453');
  const [asset, setAsset] = useState('USDC');
  const [amount, setAmount] = useState('25.00');
  const [fiatMode, setFiatMode] = useState(false);
  const [customerRef, setCustomerRef] = useState('');
  const [invoiceCustomerName, setInvoiceCustomerName] = useState('');
  const [invoiceCustomerEmail, setInvoiceCustomerEmail] = useState('');
  const [invoiceDueDate, setInvoiceDueDate] = useState('');
  const [invoiceLabel, setInvoiceLabel] = useState('');
  const [belowThresholdNote, setBelowThresholdNote] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [createdMinted, setCreatedMinted] = useState<MintedId | null>(null);
  const [cachedMintedForRetry, setCachedMintedForRetry] = useState<MintedId | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!createMode) {
      void api.listOrders().then((res) => {
        setOrders(res.data);
      }).catch(() => {});
    }
  }, [api, createMode]);

  const snap = snapshotOverride ?? getSnapshot();

  useEffect(() => {
    const defaultNet = testMode ? 'eip155:84532' : 'eip155:8453';
    setNetwork(defaultNet);
    const defaultAssets = snap.assets.filter((a) => a.network === defaultNet);
    const preferred = defaultAssets.find((a) => a.symbol === 'USDC') ?? defaultAssets[0];
    if (preferred !== undefined) {
      setAsset(preferred.symbol);
    }
  }, [testMode, snap]);

  const handleNetworkChange = (nextNet: string): void => {
    setNetwork(nextNet);
    const nextAssets = snap.assets.filter((a) => a.network === nextNet);
    if (!nextAssets.some((a) => a.symbol === asset)) {
      const preferred = nextAssets.find((a) => a.symbol === 'USDC') ?? nextAssets[0];
      setAsset(preferred?.symbol ?? '');
    }
    setCachedMintedForRetry(null);
  };

  if (!createMode) {
    return (
      <section className="zk-card zk-stack">
        <div className="zk-page-header">
          <h1>Links &amp; Invoices</h1>
          <Button
            variant="primary"
            onClick={() => {
              onNavigate(testMode ? '/test/links/new' : '/links/new');
            }}
          >
            New link
          </Button>
        </div>
        {orders.length === 0 ? (
          <p className="zk-field__hint">No payment links created yet.</p>
        ) : (
          <div className="zk-table-wrap">
            <table className="zk-table">
              <thead>
                <tr>
                  <th>Handle</th>
                  <th>Label</th>
                  <th>Status</th>
                  <th>Checkout link</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((ord) => (
                  <tr key={ord.handle}>
                    <td className="zk-mono">{ord.handle}</td>
                    <td>{ord.label ?? '—'}</td>
                    <td>
                      <span className="zk-badge">{ord.status}</span>
                    </td>
                    <td>
                      <CopyButton
                        value={`https://${payHost}/o/${ord.handle}`}
                        label="Copy short link"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  const matchingNetworks = snap.networks.filter(
    (n) => (n.family === 'eip155' || n.family === 'solana' || n.family === 'sui') && n.testnet === testMode,
  );
  const selectedNet = snap.networks.find((n) => n.caip2 === network);
  const family = selectedNet?.family ?? 'eip155';
  const networkAssets = snap.assets.filter((a) => a.network === network);

  const handleCreate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setBelowThresholdNote(null);
    try {
      // Refuse native coin on EVM reusable/per-customer (`DASH-04`, `D-39`, `D-40`)
      const chosenAssetObj = networkAssets.find((a) => a.symbol === asset || a.id === asset);
      if (
        family === 'eip155' &&
        (kind === 'reusable' || kind === 'per_customer') &&
        (chosenAssetObj?.standard === 'native' || asset === 'native' || asset === 'ETH')
      ) {
        throw new Error('Native coins cannot be used on a reusable address. Pick a token.');
      }

      if (kind === 'per_customer') {
        const cleanRef = customerRef.trim();
        if (cleanRef.length === 0 || cleanRef.length > 119) {
          throw new Error('Enter a customer reference between 1 and 119 characters.');
        }
        // Check for existing per-customer payment before minting a duplicate (`DASH-04`)
        const existing = await api.listPayments(
          new URLSearchParams({
            merchant_reference: `customer:${cleanRef}`,
            network,
          }),
          !testMode,
        );
        const found = existing.data[0];
        if (found !== undefined) {
          setCreatedOrder({
            handle: found.digest.slice(0, 12),
            label: `Customer ${cleanRef}`,
            short_url: `https://${payHost}/p/${found.id}`,
            status: found.status,
            created_at: found.created_at,
            due_date: null,
            fiat: null,
            line_items: [],
            payments: [found],
          });
          setBusy(false);
          return;
        }
      }

      // 1. Find active destination for this family and verify owner signature locally (`D-172`)
      const activeDest = destinations.find((d) => d.family === family && d.status === 'active');
      if (activeDest === undefined) {
        throw new Error(`No active payout destination pinned for ${family}. Configure one in Settings.`);
      }
      const proofCheck = await verifyDestinationOwnerProof(activeDest, merchant.owner_wallet);
      if (!proofCheck.ok) {
        throw new Error(`Destination owner-signature check failed for ${family}: ${proofCheck.reason}`);
      }

      const destAddr = activeDest.destination.split(':').slice(2).join(':') || activeDest.destination;

      // 2. Resolve exact atomic amount (convert via /v2/quotes when fiatMode is enabled)
      let atomicAmount: bigint | undefined;
      let quoteExpirySeconds: number | undefined;
      if (kind === 'single' && amount.trim().length > 0) {
        if (chosenAssetObj === undefined) {
          throw new Error(`Unknown asset "${asset}" on ${network}.`);
        }
        if (fiatMode) {
          const quoteRes = await api.getQuotes({
            fiat: 'USD',
            amount: amount.trim(),
            assets: [chosenAssetObj.id],
          });
          const q = quoteRes.quotes.find((entry) => entry.asset === chosenAssetObj.id) ?? quoteRes.quotes[0];
          if (q === undefined) {
            throw new Error(`Unable to fetch USD quote for ${chosenAssetObj.symbol} on ${network}.`);
          }
          atomicAmount = BigInt(q.amount);
          const parsedExpiryMs = Date.parse(q.expires_at);
          quoteExpirySeconds = Number.isFinite(parsedExpiryMs)
            ? Math.floor(parsedExpiryMs / 1000)
            : Math.floor(Date.now() / 1000) + 900;
        } else {
          atomicAmount = parseAmount(amount.trim(), chosenAssetObj.decimals);
        }
      }

      // 3. Check sweep threshold note using exact BigInt atomic amount (never refuses below-threshold, `D-140`)
      try {
        const mins = await api.getMinimums(network);
        const minRow = mins.data.find((m) => m.network === network && m.asset === chosenAssetObj?.id);
        if (minRow !== undefined && atomicAmount !== undefined) {
          const thr = BigInt(minRow.sweep_threshold);
          if (atomicAmount < thr) {
            setBelowThresholdNote(
              'Below zkpay sweep threshold. This payment waits at its address until more arrives or you forward it yourself.',
            );
          }
        }
      } catch {
        // Non-fatal
      }

      // 4. Mint locally in browser (reuse cached minted ID on "Try again" so Idempotency-Key replays!)
      const minted =
        cachedMintedForRetry ??
        (await mintId(
          {
            network,
            asset: chosenAssetObj?.id ?? asset,
            ...(atomicAmount !== undefined ? { amount: atomicAmount } : {}),
            ...(quoteExpirySeconds !== undefined ? { quoteExpiry: quoteExpirySeconds } : {}),
          },
          {
            destination: destAddr,
            snapshot: snap,
          },
        ));
      setCachedMintedForRetry(minted);

      // 4. Register via POST /v2/payments with Idempotency-Key = digest hex
      const merchantReference =
        kind === 'per_customer' ? `customer:${customerRef.trim()}` : undefined;
      const registered = await api.registerPayment(
        {
          id: minted.id,
          deposit_address: minted.deposit.address,
          kind,
          ...(merchantReference !== undefined ? { merchant_reference: merchantReference } : {}),
        },
        minted.digest,
      );

      // 5. Byte-for-byte registration assertion (`DASH-04`, `P16`)
      assertRegistered(minted, registered);

      // 6. Create order handle (`POST /v2/orders`)
      const order = await api.createOrder({
        payments: [minted.id],
        ...(invoiceLabel.trim().length > 0 ? { label: invoiceLabel.trim() } : {}),
        ...(merchantReference !== undefined ? { merchant_reference: merchantReference } : {}),
        ...(invoiceDueDate.trim().length > 0 ? { due_date: invoiceDueDate.trim() } : {}),
        ...(invoiceCustomerName.trim().length > 0 || invoiceCustomerEmail.trim().length > 0
          ? {
              customer: {
                ...(invoiceCustomerName.trim().length > 0 ? { name: invoiceCustomerName.trim() } : {}),
                ...(invoiceCustomerEmail.trim().length > 0 ? { email: invoiceCustomerEmail.trim() } : {}),
              },
            }
          : {}),
      });

      setCreatedMinted(minted);
      setCreatedOrder(order);
      setCachedMintedForRetry(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create payment link');
    } finally {
      setBusy(false);
    }
  };

  if (createdOrder !== null) {
    const singleId = createdMinted?.id ?? createdOrder.payments[0]?.id ?? '';
    const checkoutUrl = `https://${payHost}/p/${singleId}`;
    const shortUrl = `https://${payHost}/o/${createdOrder.handle}`;
    const printedQr = `HTTPS://${payHost.toUpperCase()}/P/${singleId.toUpperCase()}`;
    const remindText = `Hi ${invoiceCustomerName || 'there'}, a reminder that ${invoiceLabel || 'your payment'} is due${invoiceDueDate ? ` on ${invoiceDueDate}` : ''}. You can pay here: ${checkoutUrl}. Thank you, ${merchant.display_name ?? 'Merchant'}`;

    return (
      <section className="zk-card zk-stack">
        <h1>Share payment link</h1>
        {belowThresholdNote !== null ? <Banner tone="info" icon="info">{belowThresholdNote}</Banner> : null}

        <div className="zk-row">
          <CopyButton value={checkoutUrl} label="Copy full checkout link" variant="primary" />
          <CopyButton value={shortUrl} label="Copy short link (needs zkpay)" />
          <CopyButton value={remindText} label="Copy reminder message" />
        </div>

        <PaymentQR
          request={printedQr}
          kind="uri"
          {...(createdMinted !== null ? { fallbackAddress: createdMinted.deposit.address } : {})}
          caption="Printable poster / sticker QR (uppercase alphanumeric mode)"
          networkName={selectedNet?.name ?? network}
        />

        <IdText id={singleId} />

        <Button
          variant="secondary"
          onClick={() => {
            setCreatedOrder(null);
            setCreatedMinted(null);
          }}
        >
          Create another link
        </Button>
      </section>
    );
  }

  return (
    <section className="zk-card zk-stack">
      <h1>Create a payment link</h1>

      {/* 3 consolidated forms per D-172 */}
      <RadioGroup<LinkFormKind>
        name="link-kind"
        legend="Link type"
        value={kind}
        onChange={(next) => {
          setKind(next);
          setCachedMintedForRetry(null);
        }}
        options={[
          {
            value: 'single',
            label: 'One-time (Checkout or Invoice)',
            description: 'Fixed amount, optional fiat quote and collapsible invoice details',
          },
          {
            value: 'reusable',
            label: 'Reusable / Sticker',
            description: 'Permanent address for tips, donations, or counter QR stickers',
          },
          {
            value: 'per_customer',
            label: 'Per-customer',
            description: 'Permanent top-up channel keyed by customer:<ref>',
          },
        ]}
      />

      <div className="zk-grid-2">
        <div className="zk-field">
          <label className="zk-field__label" htmlFor="dash-link-net">
            Network ({testMode ? 'Testnets' : 'Mainnets'})
          </label>
          <select
            id="dash-link-net"
            className="zk-field__input"
            value={network}
            onChange={(e) => {
              handleNetworkChange(e.target.value);
            }}
          >
            {matchingNetworks.map((n) => (
              <option key={n.caip2} value={n.caip2}>
                {n.name} ({n.caip2})
              </option>
            ))}
          </select>
        </div>

        <div className="zk-field">
          <label className="zk-field__label" htmlFor="dash-link-asset">
            Asset
          </label>
          <select
            id="dash-link-asset"
            className="zk-field__input"
            value={asset}
            onChange={(e) => {
              setAsset(e.target.value);
              setCachedMintedForRetry(null);
            }}
          >
            {networkAssets.map((a) => (
              <option key={a.id} value={a.symbol}>
                {a.symbol} ({a.standard})
              </option>
            ))}
          </select>
        </div>
      </div>

      {kind === 'single' ? (
        <>
          <TextField
            label={fiatMode ? 'Amount (USD)' : `Amount (${asset})`}
            kind="amount"
            value={amount}
            onChange={(v) => {
              setAmount(v);
              setCachedMintedForRetry(null);
            }}
            hint="zkpay takes 0.5% when funds are forwarded, rounded up to the token's smallest unit. The rest goes straight to your address."
          />
          <label className="zk-checkbox">
            <input
              type="checkbox"
              checked={fiatMode}
              onChange={(e) => {
                setFiatMode(e.target.checked);
              }}
            />
            <span>Fiat-priced with advisory 15-minute price hold</span>
          </label>
          <Disclosure label="Invoice details (optional: customer, due date, label)">
            <div className="zk-stack">
              <TextField label="Invoice label" value={invoiceLabel} onChange={setInvoiceLabel} placeholder="Invoice #1042" />
              <TextField label="Customer name" value={invoiceCustomerName} onChange={setInvoiceCustomerName} />
              <TextField label="Customer email" kind="email" value={invoiceCustomerEmail} onChange={setInvoiceCustomerEmail} />
              <TextField label="Due date (YYYY-MM-DD)" value={invoiceDueDate} onChange={setInvoiceDueDate} />
            </div>
          </Disclosure>
        </>
      ) : null}

      {kind === 'per_customer' ? (
        <TextField
          label="Customer reference (stored as customer:<ref>, max 119 chars)"
          value={customerRef}
          onChange={setCustomerRef}
          placeholder="cust_12345"
        />
      ) : null}

      <Button
        variant="primary"
        busy={busy}
        onClick={() => {
          void handleCreate();
        }}
      >
        {cachedMintedForRetry !== null ? 'Try again (same Idempotency-Key)' : 'Mint & register link'}
      </Button>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
    </section>
  );
}
