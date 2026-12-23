import { encodeId, parse } from '@zkpay/core';
import { getSnapshot } from '@zkpay/registry';
import { getPublicRpcs } from '@zkpay/registry/public-rpcs';
import type { ForwardLedgerItem, Payment } from '@zkpay/sdk';
import {
  AddressBlock,
  Banner,
  Button,
  CopyButton,
  Link,
  NetworkBadge,
  PaymentRefText,
  StateCard,
  TextField,
} from '@zkpay/ui';
import {
  buildEvmPayerTransferTx,
  connectEvmWallet,
  discoverEip6963Wallets,
  sendEvmPayerTransfer,
  type EvmAddChainParams,
} from '@zkpay/wallets';
import { useEffect, useState, type ReactElement } from 'react';
import type { Address } from 'viem';
import {
  DashboardApiClient,
  type DestinationRecord,
} from '../api-client.ts';
import { dashboardHref } from '../router.ts';
import { isPaymentDestinationPinned } from '../verification.ts';

export interface HomeScreenProps {
  readonly api: DashboardApiClient;
  readonly testMode: boolean;
  readonly destinations: readonly DestinationRecord[];
  readonly onNavigate: (path: string) => void;
}

export function HomeScreen({
  api,
  testMode,
  destinations,
  onNavigate,
}: HomeScreenProps): ReactElement {
  const [payments, setPayments] = useState<readonly Payment[]>([]);
  const [forwards, setForwards] = useState<readonly ForwardLedgerItem[]>([]);

  useEffect(() => {
    void api.listPayments(new URLSearchParams({ limit: '50' }), !testMode).then((res) => {
      setPayments(res.data);
    }).catch(() => {});
    void api.listForwards(new URLSearchParams({ limit: '20' }), !testMode).then((res) => {
      setForwards(res.data);
    }).catch(() => {});
  }, [api, testMode]);

  const exceptionStatuses = new Set(['partial', 'overpaid', 'wrong_asset', 'wrong_network', 'below_minimum', 'held']);
  const exceptionCount = payments.filter((p) => exceptionStatuses.has(p.status)).length;
  const activeDests = destinations.filter((d) => d.status === 'active');

  return (
    <div className="zk-stack zk-stack--lg">
      <div className="zk-page-header">
        <div className="zk-stack zk-stack--xs">
          <h1>{testMode ? 'Home (Test Mode Sandbox)' : 'Merchant Home'}</h1>
          <p className="zk-field__hint">
            Funds move straight from each payment address to your pinned payout destinations. zkpay
            never holds merchant balances.
          </p>
        </div>
        <div className="zk-row">
          <Button
            variant="primary"
            onClick={() => {
              onNavigate(dashboardHref('/links/new', testMode));
            }}
          >
            Create payment link
          </Button>
        </div>
      </div>

      <div className="zk-kpi-grid">
        <div className="zk-kpi-card">
          <span className="zk-kpi-card__label">Recent payments</span>
          <span className="zk-kpi-card__value">{String(payments.length)}</span>
        </div>
        <div className="zk-kpi-card">
          <span className="zk-kpi-card__label">Settled forwards</span>
          <span className="zk-kpi-card__value">{String(forwards.length)}</span>
        </div>
        <div className="zk-kpi-card">
          <span className="zk-kpi-card__label">Needs attention</span>
          <span className="zk-kpi-card__value">{String(exceptionCount)}</span>
        </div>
        <div className="zk-kpi-card">
          <span className="zk-kpi-card__label">Active payout destinations</span>
          <span className="zk-kpi-card__value">{String(activeDests.length)}</span>
        </div>
      </div>

      <section className="zk-card zk-stack">
        <h2>Quick actions</h2>
        <div className="zk-row">
          <Button
            variant="secondary"
            onClick={() => {
              onNavigate(dashboardHref('/forwards', testMode));
            }}
          >
            Forwards ledger
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              onNavigate(dashboardHref('/settings/recovery-kit', testMode));
            }}
          >
            Download Recovery Kit
          </Button>
        </div>
      </section>
    </div>
  );
}

export interface PaymentsListScreenProps {
  readonly api: DashboardApiClient;
  readonly testMode: boolean;
  readonly searchParams: URLSearchParams;
  readonly destinations: readonly DestinationRecord[];
  readonly onNavigate: (path: string) => void;
}

export function PaymentsListScreen({
  api,
  testMode,
  searchParams,
  destinations,
  onNavigate,
}: PaymentsListScreenProps): ReactElement {
  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') ?? '');
  const [items, setItems] = useState<readonly Payment[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [exportCsv, setExportCsv] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const searchKey = searchParams.toString();

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(searchKey);
    void api
      .listPayments(params, !testMode)
      .then((res) => {
        if (!active) return;
        setItems(res.data);
        setNextCursor(res.next_cursor);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Failed to load payments');
      });
    return () => {
      active = false;
    };
  }, [api, testMode, searchKey]);

  const applyFilters = (nextStatus: string, nextQ: string, cursor?: string): void => {
    // Run local `parse(input)` first (`DASH-05`)
    const trimmedQ = nextQ.trim();
    let effectiveQ = trimmedQ;
    if (trimmedQ.length > 0) {
      const parsed = parse(trimmedQ);
      if (parsed.kind === 'id') {
        setError(null);
        onNavigate(dashboardHref(`/payments/${encodeId(parsed.id.payload)}`, testMode));
        return;
      }
      if (parsed.kind === 'error') {
        setError(`Invalid payment id: ${parsed.error.message}`);
        return;
      }
      if (parsed.kind === 'candidates') {
        const refCand = parsed.items.find((c) => c.kind === 'paymentRef');
        if (refCand !== undefined) {
          effectiveQ = refCand.ref;
        }
      }
    }
    setError(null);
    const qs = new URLSearchParams();
    if (nextStatus.length > 0) qs.set('status', nextStatus);
    if (effectiveQ.length > 0) qs.set('q', effectiveQ);
    if (cursor !== undefined) qs.set('cursor', cursor);
    const suffix = qs.toString();
    onNavigate(`${dashboardHref('/payments', testMode)}${suffix.length > 0 ? `?${suffix}` : ''}`);
  };

  return (
    <section className="zk-card zk-stack">
      <div className="zk-page-header">
        <h1>Payments</h1>
        <Button
          variant="secondary"
          onClick={() => {
            void api.exportPayments('csv', !testMode).then(setExportCsv);
          }}
        >
          Export CSV
        </Button>
      </div>

      <div className="zk-inline-form">
        <TextField
          label="Search (ref, order ref, id, digest, address, tx hash)"
          value={query}
          onChange={setQuery}
          hint="A payment ref finds a payment in zkpay. To recover funds you need the full payment record."
        />
        <div className="zk-field">
          <label className="zk-field__label" htmlFor="pay-status-filter">
            Status
          </label>
          <select
            id="pay-status-filter"
            className="zk-field__input"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              applyFilters(e.target.value, query);
            }}
          >
            <option value="">All statuses</option>
            <option value="waiting">Waiting</option>
            <option value="seen">Seen</option>
            <option value="confirming">Confirming</option>
            <option value="paid">Paid</option>
            <option value="partial">Partial</option>
            <option value="overpaid">Overpaid</option>
            <option value="wrong_asset">Wrong asset</option>
            <option value="wrong_network">Wrong network</option>
            <option value="below_minimum">Below minimum</option>
            <option value="held">Held</option>
          </select>
        </div>
        <Button
          variant="primary"
          onClick={() => {
            applyFilters(statusFilter, query);
          }}
        >
          Search
        </Button>
      </div>

      {error !== null ? <Banner tone="danger" icon="alert">{error}</Banner> : null}

      {exportCsv !== null ? (
        <div className="zk-card zk-card--subtle zk-stack zk-stack--sm">
          <strong>Payments CSV ready</strong>
          <div>
            <CopyButton value={exportCsv} label="Copy CSV" />
          </div>
        </div>
      ) : null}

      <div className="zk-table-wrap">
        <table className="zk-table">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Network</th>
              <th>Kind</th>
              <th>Status</th>
              <th>Settlement</th>
              <th>Destination check</th>
            </tr>
          </thead>
        <tbody>
          {items.map((p) => {
            const pinState: 'pinned' | 'unpinned' | 'unknown' =
              destinations.length === 0
                ? 'unknown'
                : isPaymentDestinationPinned(p.id, destinations)
                  ? 'pinned'
                  : 'unpinned';
            const href = dashboardHref(`/payments/${p.id}`, testMode);
            return (
              <tr key={p.id}>
                <td>
                  <Link
                    href={href}
                    onClick={() => {
                      onNavigate(href);
                    }}
                  >
                    <PaymentRefText paymentRef={p.ref} />
                  </Link>
                </td>
                <td>
                  <NetworkBadge networkName={p.network} testnet={!p.livemode} />
                </td>
                <td>{p.kind}</td>
                <td>{p.kind === 'single' ? p.status : `Arrivals (${String(p.transfers.length)})`}</td>
                <td>{p.settlement_status}</td>
                <td>
                  {pinState === 'pinned' ? (
                    <span>Matches your pinned list</span>
                  ) : pinState === 'unknown' ? (
                    <span className="zk-field__hint">Not checked (no pinned destinations)</span>
                  ) : (
                    <span className="zk-field__error">Not your address</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
        </table>
      </div>

      {nextCursor !== null ? (
        <Button
          variant="secondary"
          onClick={() => {
            applyFilters(statusFilter, query, nextCursor);
          }}
        >
          Next page
        </Button>
      ) : null}
    </section>
  );
}

export interface PaymentDetailScreenProps {
  readonly api: DashboardApiClient;
  readonly paymentId: string;
  readonly payHost: string;
  readonly destinations: readonly DestinationRecord[];
}

export function PaymentDetailScreen({
  api,
  paymentId,
  payHost,
  destinations,
}: PaymentDetailScreenProps): ReactElement {
  const [payment, setPayment] = useState<Payment | null>(null);
  const [refundTo, setRefundTo] = useState('');
  const [refundConfirmedNotExchange, setRefundConfirmedNotExchange] = useState(false);
  const [refundTxHash, setRefundTxHash] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void api.getPayment(paymentId).then((p) => {
      setPayment(p);
      const firstFrom = p.transfers[0]?.from;
      if (firstFrom !== undefined && firstFrom !== null) {
        const clean = firstFrom.split(':').slice(2).join(':') || firstFrom;
        setRefundTo(clean);
      }
      const existingRefund = p.owner?.refund_tx_hash;
      if (typeof existingRefund === 'string') {
        setRefundTxHash(existingRefund);
      }
    }).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Failed to load payment');
    });
  }, [api, paymentId]);

  if (error !== null) {
    return <Banner tone="danger" icon="alert">{error}</Banner>;
  }
  if (payment === null) {
    return <section className="zk-card">Loading payment...</section>;
  }

  const pinState: 'pinned' | 'unpinned' | 'unknown' =
    destinations.length === 0
      ? 'unknown'
      : isPaymentDestinationPinned(payment.id, destinations)
        ? 'pinned'
        : 'unpinned';
  const isEvmPayment = payment.scheme.startsWith('eip155/');

  const handleWalletRefund = async (): Promise<void> => {
    setError(null);
    setStatusMsg(null);
    try {
      const wallets = discoverEip6963Wallets();
      const first = wallets[0];
      if (first === undefined) {
        throw new Error('Connect an EVM wallet or paste the refund transaction hash manually below.');
      }
      const { address } = await connectEvmWallet(first.provider);
      const chainId = Number.parseInt(payment.network.split(':')[1] ?? '0', 10);
      const tokenMatch = /\/erc20:(0x[0-9a-fA-F]{40})$/.exec(payment.asset);
      const tokenAddress = tokenMatch?.[1] !== undefined ? (tokenMatch[1] as Address) : null;
      const amountAtomic = BigInt(payment.received.confirmed || payment.amount || '0');
      // Explicitly verify transfer-only helper (`D-71`)
      buildEvmPayerTransferTx({
        chainId,
        from: address,
        depositAddress: refundTo.trim() as Address,
        amountAtomic,
        tokenAddress,
      });
      const snap = getSnapshot();
      const netMeta = snap.networks.find((n) => n.caip2 === payment.network);
      const nativeMeta = snap.assets.find(
        (a) => a.network === payment.network && a.standard === 'native',
      );
      const rpcUrls = getPublicRpcs(payment.network).filter((u) => /^https?:\/\//i.test(u));
      const addChainParams: EvmAddChainParams | undefined =
        netMeta !== undefined && rpcUrls.length > 0
          ? {
              chainName: netMeta.name,
              nativeCurrency: {
                name: nativeMeta?.symbol === 'ETH' ? 'Ether' : (nativeMeta?.symbol ?? 'ETH'),
                symbol: nativeMeta?.symbol ?? 'ETH',
                decimals: nativeMeta?.decimals ?? 18,
              },
              rpcUrls,
              ...(netMeta.explorers.length > 0
                ? { blockExplorerUrls: netMeta.explorers.map((e) => e.base) }
                : {}),
            }
          : undefined;
      const tx = await sendEvmPayerTransfer(
        first.provider,
        {
          chainId,
          from: address,
          depositAddress: refundTo.trim() as Address,
          amountAtomic,
          tokenAddress,
        },
        addChainParams,
      );
      const updated = await api.recordResolution(payment.id, {
        resolution: 'refunded',
        refund_tx_hash: tx,
      });
      setPayment(updated);
      setRefundTxHash(tx);
      setStatusMsg(`Refund sent and persisted (${tx})`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Refund failed');
    }
  };

  const handlePersistManualRefund = async (): Promise<void> => {
    setError(null);
    try {
      const updated = await api.recordResolution(payment.id, {
        resolution: 'refunded',
        ...(refundTxHash.trim().length > 0 ? { refund_tx_hash: refundTxHash.trim() } : {}),
      });
      setPayment(updated);
      setStatusMsg('Resolution and refund_tx_hash saved on server.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save resolution');
    }
  };

  return (
    <div className="zk-stack">
      <section className="zk-card zk-stack">
        <h1>
          Payment <PaymentRefText paymentRef={payment.ref} />
        </h1>
        {pinState === 'unpinned' ? (
          <Banner tone="danger" icon="alert" surface="trust">
            Not your address — this payment ID binds a destination outside your active and retired
            destinations list.
          </Banner>
        ) : pinState === 'unknown' ? (
          <Banner tone="warning" icon="alert" surface="trust">
            Destination not verified against your pinned list because no pinned destinations are
            loaded for this account yet.
          </Banner>
        ) : null}

        <StateCard status={payment.status} />

        <AddressBlock
          address={payment.deposit_address}
          networkName={payment.network}
          caseSensitive={payment.scheme.startsWith('solana/')}
          variant="checked"
        />

        <div className="zk-row">
          <Link href={`https://${payHost}/x/${payment.id}`} external>
            Open in Explorer (Record)
          </Link>
          <Link href={`https://${payHost}/x/${payment.id}#area=forward`} external>
            Forward or recover without zkpay
          </Link>
        </div>

        {typeof payment.owner?.refund_tx_hash === 'string' ? (
          <Banner tone="info" icon="check">
            Persisted refund tx: <bdi dir="ltr" className="zk-mono">{payment.owner.refund_tx_hash}</bdi>
          </Banner>
        ) : null}
      </section>

      <section className="zk-card zk-stack">
        <h2>Transfers ({String(payment.transfers.length)}) &amp; Settlements ({String(payment.settlements.length)})</h2>
        <div className="zk-table-wrap">
          <table className="zk-table">
          <thead>
            <tr>
              <th>Kind</th>
              <th>Tx Hash</th>
              <th>Amount / Merchant Net</th>
              <th>Fee</th>
            </tr>
          </thead>
          <tbody>
            {payment.transfers.map((t, i) => (
              <tr key={`t-${String(i)}`}>
                <td>Transfer ({t.status})</td>
                <td className="zk-mono">{t.tx_hash}</td>
                <td className="zk-mono">{t.amount}</td>
                <td>—</td>
              </tr>
            ))}
            {payment.settlements.map((s, i) => (
              <tr key={`s-${String(i)}`}>
                <td>Settlement ({s.kind})</td>
                <td className="zk-mono">{s.tx_hash}</td>
                <td className="zk-mono">{s.merchant_amount}</td>
                <td className="zk-mono">{s.fee_amount}</td>
              </tr>
            ))}
          </tbody>
          </table>
        </div>
      </section>

      {/* Refund helper (`DASH-09`): transfer-only + mandatory exchange warning confirmation tick */}
      <section className="zk-card zk-stack">
        <h2>Refund helper (transfer-only)</h2>
        <Banner tone="warning" icon="alert">
          Never blindly refund to the sender address — if the customer paid from a centralized
          exchange hot wallet, funds sent back there may be lost. Confirm a self-custody refund
          address with the customer first.
        </Banner>
        <TextField
          label="Customer refund destination address"
          kind="address"
          value={refundTo}
          onChange={setRefundTo}
        />
        <label className="zk-checkbox">
          <input
            type="checkbox"
            checked={refundConfirmedNotExchange}
            onChange={(e) => {
              setRefundConfirmedNotExchange(e.target.checked);
            }}
          />
          <span>I confirmed with the customer that this is their own wallet, not an exchange hot wallet</span>
        </label>
        <div className="zk-row">
          {isEvmPayment ? (
            <Button
              variant="primary"
              disabled={!refundConfirmedNotExchange || refundTo.trim().length === 0}
              onClick={() => {
                void handleWalletRefund();
              }}
            >
              Send transfer-only refund from wallet
            </Button>
          ) : (
            <span className="zk-field__hint">
              Direct browser-wallet refund is available for EVM networks. For {payment.network},
              send the refund transfer from your wallet and record the transaction hash below.
            </span>
          )}
        </div>
        <div className="zk-row">
          <TextField
            label="Or persist refund transaction hash manually"
            kind="id"
            value={refundTxHash}
            onChange={setRefundTxHash}
            placeholder="0x..."
          />
          <Button
            variant="secondary"
            onClick={() => {
              void handlePersistManualRefund();
            }}
          >
            Mark refunded &amp; save tx hash
          </Button>
        </div>
        {statusMsg !== null ? <Banner tone="success" icon="check">{statusMsg}</Banner> : null}
      </section>
    </div>
  );
}

/**
 * Forwards (Payouts) Reconciliation Ledger (`DASH-09`, `API-06`, `D-172`):
 * keyed by `sweep_tx_hash` with gross = fee + net landed, constituent payments drawer, and CSV export.
 */
export function ForwardsLedgerScreen({
  api,
  testMode,
  searchParams,
  onNavigate,
}: {
  readonly api: DashboardApiClient;
  readonly testMode: boolean;
  readonly searchParams: URLSearchParams;
  readonly onNavigate: (path: string) => void;
}): ReactElement {
  const [items, setItems] = useState<readonly ForwardLedgerItem[]>([]);
  const [expandedTx, setExpandedTx] = useState<string | null>(null);
  const [csvText, setCsvText] = useState<string | null>(null);

  const key = searchParams.toString();
  useEffect(() => {
    void api.listForwards(new URLSearchParams(key), !testMode).then((res) => {
      setItems(res.data);
    }).catch(() => {});
  }, [api, testMode, key]);

  return (
    <section className="zk-card zk-stack">
      <div className="zk-page-header">
        <h1>Forwards (Payouts) Reconciliation Ledger</h1>
        <Button
          variant="secondary"
          onClick={() => {
            void api.exportForwardsCsv(!testMode).then(setCsvText);
          }}
        >
          Export CSV
        </Button>
      </div>
      <p className="zk-field__hint">
        Reconciles every on-chain payout transaction (`sweep_tx_hash`) to its constituent payments
        with exact on-chain gross, zkpay fee, and net landed amounts.
      </p>

      {csvText !== null ? (
        <div className="zk-card zk-card--subtle zk-stack zk-stack--sm">
          <strong>Forwards CSV ready</strong>
          <div>
            <CopyButton value={csvText} label="Copy Forwards CSV" />
          </div>
        </div>
      ) : null}

      <div className="zk-table-wrap">
        <table className="zk-table">
        <thead>
          <tr>
            <th>Sweep Tx</th>
            <th>Network</th>
            <th>Asset</th>
            <th>Gross</th>
            <th>Fee (0.5%)</th>
            <th>Net landed</th>
            <th>Payments</th>
          </tr>
        </thead>
        <tbody>
          {items.map((row) => (
            <tr key={`${row.network}-${row.tx_hash}`}>
              <td className="zk-mono">{row.tx_hash.slice(0, 14)}...</td>
              <td>{row.network}</td>
              <td className="zk-mono">{row.asset}</td>
              <td className="zk-mono">{row.gross_amount}</td>
              <td className="zk-mono">{row.fee_amount}</td>
              <td className="zk-mono">{row.net_amount}</td>
              <td>
                <Button
                  variant="quiet"
                  onClick={() => {
                    setExpandedTx(expandedTx === row.tx_hash ? null : row.tx_hash);
                  }}
                >
                  {String(row.payments.length)} payment(s)
                </Button>
                {expandedTx === row.tx_hash ? (
                  <ul className="zk-stack">
                    {row.payments.map((cp) => (
                      <li key={cp.id}>
                        <Link
                          href={dashboardHref(`/payments/${cp.id}`, testMode)}
                          onClick={() => {
                            onNavigate(dashboardHref(`/payments/${cp.id}`, testMode));
                          }}
                        >
                          {cp.ref}
                          {cp.merchant_reference !== null ? ` (${cp.merchant_reference})` : ''}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </td>
            </tr>
          ))}
        </tbody>
        </table>
      </div>
    </section>
  );
}

/**
 * Exceptions Queue (`DASH-06`, `D-126`): surfaces wrong-network, wrong-asset, partial, overpaid,
 * held, and below-minimum payments with merchant self-forward (never asking zkpay to forward wrong-network funds).
 */
export function ExceptionsScreen({
  api,
  testMode,
  payHost,
  onNavigate,
}: {
  readonly api: DashboardApiClient;
  readonly testMode: boolean;
  readonly payHost: string;
  readonly onNavigate: (path: string) => void;
}): ReactElement {
  const [items, setItems] = useState<readonly Payment[]>([]);

  useEffect(() => {
    void api.listPayments(new URLSearchParams({ limit: '100' }), !testMode).then((res) => {
      const exc = new Set(['partial', 'overpaid', 'wrong_asset', 'wrong_network', 'below_minimum', 'held']);
      setItems(res.data.filter((p) => exc.has(p.status)));
    }).catch(() => {});
  }, [api, testMode]);

  return (
    <section className="zk-card zk-stack">
      <h1>Exceptions Queue</h1>
      <p className="zk-field__hint">
        Wrong-network funds are never swept by zkpay&apos;s bot — forward them directly with your
        own wallet using the Explorer Forward tool if you control that address on the other network.
      </p>
      {items.length === 0 ? (
        <p className="zk-field__hint">No open exceptions.</p>
      ) : (
        <div className="zk-table-wrap">
          <table className="zk-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Status</th>
                <th>Network</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link
                      href={dashboardHref(`/payments/${p.id}`, testMode)}
                      onClick={() => {
                        onNavigate(dashboardHref(`/payments/${p.id}`, testMode));
                      }}
                    >
                      {p.ref}
                    </Link>
                  </td>
                  <td>
                    <span className="zk-badge zk-badge--warning">{p.status}</span>
                  </td>
                  <td>{p.network}</td>
                  <td className="zk-row">
                    <Link href={`https://${payHost}/x/${p.id}#area=forward`} external>
                      Forward with my wallet
                    </Link>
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
