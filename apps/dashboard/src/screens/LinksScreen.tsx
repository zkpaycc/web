import { parseExactDecimal } from '@zkpay/i18n';
import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { mintId, type MintedId, type Payment } from '@zkpay/sdk';
import { Banner, Button, CopyButton, IdText, PaymentQR, RadioGroup, TextField } from '@zkpay/ui';
import { useEffect, useState, type ReactElement } from 'react';
import {
  DashboardApiClient,
  type DestinationRecord,
  type MerchantProfile,
  type PaymentWarning,
} from '../api-client.ts';
import { dashboardHref } from '../router.ts';
import { assertRegistered, isSameOpenPayment, verifyDestinationOwnerProof } from '../verification.ts';

export type LinkFormKind = 'payment' | 'reusable' | 'per_customer';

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

const MAX_CUSTOMER_REF_LENGTH = 119;

function checkoutLink(payHost: string, id: string): string {
  return `https://${payHost}/p/${id}`;
}

/** Payment links (`DASH-04`, `D-172`): the list, and the form that creates one. */
export function LinksScreen({
  createMode,
  snapshotOverride,
  ...props
}: LinksScreenProps): ReactElement {
  if (!createMode) return <PaymentLinksList {...props} />;
  return <CreateLink key={String(props.testMode)} snapshot={snapshotOverride ?? getSnapshot()} {...props} />;
}

type PaymentLinksListProps = Pick<LinksScreenProps, 'api' | 'testMode' | 'payHost' | 'onNavigate'>;

function PaymentLinksList({
  api,
  testMode,
  payHost,
  onNavigate,
}: PaymentLinksListProps): ReactElement {
  const [payments, setPayments] = useState<readonly Payment[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .listPayments(new URLSearchParams(), !testMode)
      .then((page) => {
        if (!active) return;
        setPayments(page.data);
        setHasMore(page.next_cursor !== null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load payment links');
      });
    return () => {
      active = false;
    };
  }, [api, testMode]);

  return (
    <section className="zk-card zk-stack">
      <div className="zk-page-header">
        <h1>Payment links</h1>
        <Button
          variant="primary"
          onClick={() => {
            onNavigate(dashboardHref('/links/new', testMode));
          }}
        >
          New link
        </Button>
      </div>
      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
      {error === null && payments.length === 0 ? (
        <p className="zk-field__hint">No payment links created yet.</p>
      ) : null}
      {payments.length > 0 ? (
        <div className="zk-table-wrap">
          <table className="zk-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Kind</th>
                <th>Status</th>
                <th>Checkout link</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="zk-mono">{payment.ref}</td>
                  <td>{payment.kind}</td>
                  <td>
                    <span className="zk-badge">{payment.status}</span>
                  </td>
                  <td>
                    <CopyButton value={checkoutLink(payHost, payment.id)} label="Copy checkout link" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {hasMore ? (
        <Button
          variant="secondary"
          onClick={() => {
            onNavigate(dashboardHref('/payments', testMode));
          }}
        >
          See all payments
        </Button>
      ) : null}
    </section>
  );
}

interface SharedPayment {
  readonly id: string;
  readonly depositAddress: string;
  readonly networkName: string;
  readonly assetSymbol: string;
  readonly amount: string;
  readonly warnings: readonly PaymentWarning[];
}

interface CreateLinkProps extends Omit<LinksScreenProps, 'createMode' | 'snapshotOverride'> {
  readonly snapshot: Snapshot;
}

/**
 * Mints in the browser, and only to a destination the owner wallet signed. The registered payment
 * must match the minted one byte for byte.
 */
function CreateLink({
  api,
  merchant,
  destinations,
  testMode,
  payHost,
  snapshot,
}: CreateLinkProps): ReactElement {
  const [kind, setKind] = useState<LinkFormKind>('payment');
  const [network, setNetwork] = useState(testMode ? 'eip155:84532' : 'eip155:8453');
  const [assetSymbol, setAssetSymbol] = useState('USDC');
  const [amount, setAmount] = useState('25.00');
  const [customerRef, setCustomerRef] = useState('');
  const [mintedForRetry, setMintedForRetry] = useState<MintedId | null>(null);
  const [shared, setShared] = useState<SharedPayment | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const networks = snapshot.networks.filter(
    (n) => (n.family === 'eip155' || n.family === 'solana' || n.family === 'sui') && n.testnet === testMode,
  );
  const selectedNetwork = networks.find((n) => n.caip2 === network);
  const networkName = selectedNetwork?.name ?? network;
  const networkAssets = snapshot.assets.filter((a) => a.network === network);
  const typedAmount = kind === 'payment' ? amount.trim() : '';

  /** A changed field is a new payment, so the next attempt must not resend the old one. */
  const editing =
    <T,>(set: (value: T) => void) =>
    (value: T): void => {
      set(value);
      setMintedForRetry(null);
    };

  const handleNetworkChange = editing((nextNetwork: string): void => {
    setNetwork(nextNetwork);
    const nextAssets = snapshot.assets.filter((a) => a.network === nextNetwork);
    if (!nextAssets.some((a) => a.symbol === assetSymbol)) {
      const preferred = nextAssets.find((a) => a.symbol === 'USDC') ?? nextAssets[0];
      setAssetSymbol(preferred?.symbol ?? '');
    }
  });

  const signedDestination = async (): Promise<string> => {
    const family = selectedNetwork?.family;
    const active = destinations.find((d) => d.family === family && d.status === 'active');
    if (active === undefined) {
      throw new Error(`No active payout destination for ${networkName}. Configure one in Settings.`);
    }
    const proof = await verifyDestinationOwnerProof(active, merchant.owner_wallet);
    if (!proof.ok) {
      throw new Error(`Destination owner-signature check failed for ${networkName}: ${proof.reason}`);
    }
    return active.destination.split(':').slice(2).join(':') || active.destination;
  };

  const mintPayment = async (): Promise<MintedId> => {
    const asset = networkAssets.find((a) => a.symbol === assetSymbol);
    if (asset === undefined) {
      throw new Error(`Unknown asset "${assetSymbol}" on ${networkName}.`);
    }
    const destination = await signedDestination();
    return mintId(
      {
        network,
        asset: asset.id,
        ...(typedAmount.length > 0 ? { amount: parseExactDecimal(typedAmount, asset.decimals) } : {}),
      },
      { destination, snapshot },
    );
  };

  const findCustomerPayment = async (
    merchantReference: string,
    minted: MintedId,
  ): Promise<Payment | undefined> => {
    const page = await api.listPayments(
      new URLSearchParams({ merchant_reference: merchantReference, network }),
      !testMode,
    );
    return page.data.find(
      (p) => p.owner?.merchant_reference === merchantReference && isSameOpenPayment(p.id, minted.id),
    );
  };

  const customerReference = (): string => {
    const ref = customerRef.trim();
    if (ref.length === 0 || ref.length > MAX_CUSTOMER_REF_LENGTH) {
      throw new Error(
        `Enter a customer reference between 1 and ${String(MAX_CUSTOMER_REF_LENGTH)} characters.`,
      );
    }
    return `customer:${ref}`;
  };

  const createOrFindPayment = async (): Promise<SharedPayment> => {
    const merchantReference = kind === 'per_customer' ? customerReference() : undefined;
    const minted = mintedForRetry ?? (await mintPayment());
    const link = { networkName, assetSymbol, amount: typedAmount };
    if (merchantReference !== undefined) {
      const existing = await findCustomerPayment(merchantReference, minted);
      if (existing !== undefined) {
        return { ...link, id: existing.id, depositAddress: existing.deposit_address, warnings: [] };
      }
    }

    setMintedForRetry(minted);
    const registered = await api.registerPayment(
      {
        id: minted.id,
        deposit_address: minted.deposit.address,
        ...(kind !== 'payment' ? { kind } : {}),
        ...(merchantReference !== undefined ? { merchant_reference: merchantReference } : {}),
      },
      minted.digest,
    );
    assertRegistered(minted, registered);
    if (merchantReference !== undefined && registered.owner?.merchant_reference !== merchantReference) {
      throw new Error('zkpay did not save the customer reference. Reload the page and try again.');
    }
    return {
      ...link,
      id: minted.id,
      depositAddress: minted.deposit.address,
      warnings: registered.warnings ?? [],
    };
  };

  const handleCreate = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      setShared(await createOrFindPayment());
      setMintedForRetry(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to create payment link');
    } finally {
      setBusy(false);
    }
  };

  if (shared !== null) {
    return (
      <SharePaymentLink
        payment={shared}
        payHost={payHost}
        onCreateAnother={() => {
          setShared(null);
        }}
      />
    );
  }

  return (
    <section className="zk-card zk-stack">
      <h1>Create a payment link</h1>

      <RadioGroup<LinkFormKind>
        name="link-kind"
        legend="Link type"
        value={kind}
        onChange={editing(setKind)}
        options={[
          {
            value: 'payment',
            label: 'Payment',
            description:
              'One payment of the amount you enter. Leave it empty to take any amount, any number of times',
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
            {networks.map((n) => (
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
            value={assetSymbol}
            onChange={(e) => {
              editing(setAssetSymbol)(e.target.value);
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

      {kind === 'payment' ? (
        <TextField
          label={`Amount (${assetSymbol})`}
          kind="amount"
          value={amount}
          onChange={editing(setAmount)}
          hint="zkpay takes 0.5% when funds are forwarded, rounded up to the token's smallest unit. The rest goes straight to your address."
        />
      ) : null}

      {kind === 'per_customer' ? (
        <TextField
          label={`Customer reference (stored as customer:<ref>, max ${String(MAX_CUSTOMER_REF_LENGTH)} chars)`}
          value={customerRef}
          onChange={editing(setCustomerRef)}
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
        {mintedForRetry !== null ? 'Try again (same Idempotency-Key)' : 'Mint & register link'}
      </Button>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}
    </section>
  );
}

interface SharePaymentLinkProps {
  readonly payment: SharedPayment;
  readonly payHost: string;
  readonly onCreateAnother: () => void;
}

function SharePaymentLink({ payment, payHost, onCreateAnother }: SharePaymentLinkProps): ReactElement {
  return (
    <section className="zk-card zk-stack">
      <h1>Share payment link</h1>
      <p>
        {`Takes ${payment.amount || 'any amount of'} ${payment.assetSymbol} on ${payment.networkName}`}
      </p>
      {payment.warnings.map((warning) => (
        <Banner key={warning.code} tone="info" icon="info">
          {warning.message}
        </Banner>
      ))}

      <div className="zk-row">
        <CopyButton
          value={checkoutLink(payHost, payment.id)}
          label="Copy checkout link"
          variant="primary"
        />
      </div>

      <PaymentQR
        request={`HTTPS://${payHost.toUpperCase()}/P/${payment.id.toUpperCase()}`}
        kind="uri"
        fallbackAddress={payment.depositAddress}
        caption="Printable poster / sticker QR (uppercase alphanumeric mode)"
        networkName={payment.networkName}
      />

      <IdText id={payment.id} />

      <Button variant="secondary" onClick={onCreateAnother}>
        Create another link
      </Button>
    </section>
  );
}
