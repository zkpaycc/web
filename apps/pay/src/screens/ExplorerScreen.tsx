import { IdError, decodeId, digest, encodeId, parse, paymentRef } from '@zkpay/core';
import { formatExactDecimal, type SupportedLocale } from '@zkpay/i18n';
import { SPEC_REF } from '@zkpay/registry';
import {
  AddressBlock,
  Banner,
  Button,
  CopyButton,
  Disclosure,
  ForwardPreview,
  IdText,
  Link,
  NetworkBadge,
  NetworkBand,
  PasteButton,
  PaymentQR,
  PaymentRefText,
  RouteBadge,
  StopScreen,
  TextField,
  useUiStrings,
} from '@zkpay/ui';
import { connectEvmWallet, discoverEip6963Wallets, sendEvmSweepTx } from '@zkpay/wallets';
import { useEffect, useState, type ReactElement } from 'react';
import type { Address, Hex } from 'viem';
import {
  runPaymentPipeline,
  type PaymentPipelineResult,
  type PipelineOptions,
} from '../pipeline.ts';
import { formatPayHref, type PayStateParams } from '../router.ts';
import {
  exportWatchCsv,
  exportWatchJson,
  importWatchFile,
  listWatchEntries,
  removeWatchEntry,
  upsertWatchEntry,
  type WatchEntry,
} from '../watch-store.ts';

export interface ExplorerHomeProps {
  readonly isMirrorFragment: boolean;
  readonly merchantMode: boolean;
  readonly onNavigate: (href: string) => void;
}

export function ExplorerHomeScreen({
  isMirrorFragment,
  merchantMode,
  onNavigate,
}: ExplorerHomeProps): ReactElement {
  const [input, setInput] = useState('');
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [orderIds, setOrderIds] = useState<readonly string[]>([]);
  const [entries, setEntries] = useState<readonly WatchEntry[]>([]);
  const [importText, setImportText] = useState('');
  const [importReport, setImportReport] = useState<string | null>(null);

  const reloadWatch = (): void => {
    void listWatchEntries().then(setEntries);
  };

  useEffect(() => {
    reloadWatch();
  }, []);

  const handleLookup = (rawInput: string): void => {
    const trimmed = rawInput.trim();
    if (trimmed.length === 0) return;
    setLookupMsg(null);
    setOrderIds([]);

    const parsed = parse(trimmed);
    if (parsed.kind === 'id') {
      const canonical = encodeId(parsed.id.fields);
      onNavigate(formatPayHref(`/x/${canonical}`, undefined, isMirrorFragment));
      return;
    }
    if (parsed.kind === 'order') {
      setOrderIds(
        parsed.ids
          .filter((item): item is Exclude<typeof item, IdError> => !(item instanceof IdError))
          .map((item) => encodeId(item.fields)),
      );
      return;
    }
    if (parsed.kind === 'candidates') {
      const first = parsed.items[0];
      if (first?.kind === 'address') {
        onNavigate(
          formatPayHref(
            `/x/addr/${first.family}/${encodeURIComponent(first.address)}`,
            undefined,
            isMirrorFragment,
          ),
        );
        return;
      }
      if (first?.kind === 'chainRequest') {
        setLookupMsg(
          `This is a chain-native payment request for ${first.address}, not a zkpay payment id.`,
        );
        return;
      }
      if (first?.kind === 'paymentRef' || first?.kind === 'digest' || first?.kind === 'shortLink') {
        setLookupMsg(
          'Needs zkpay to look up. This page works without zkpay, so it does not ask automatically.',
        );
        return;
      }
      if (first?.kind === 'txHash') {
        setLookupMsg(`Transaction hash detected (${first.hash.slice(0, 12)}...). Look it up in a block explorer.`);
        return;
      }
    }
    setLookupMsg(
      'This id is damaged — a character was changed or lost. Copy it again from the source. Nothing was sent.',
    );
  };

  const handleImport = async (fmt: 'json' | 'csv' | 'jsonl'): Promise<void> => {
    const report = await importWatchFile(importText, fmt, fmt === 'jsonl' ? 'kit' : 'import');
    setImportReport(
      `Imported ${String(report.added)} record(s), skipped ${String(report.duplicates)} duplicate(s), ${String(report.errors.length)} error(s).`,
    );
    reloadWatch();
  };

  return (
    <div className="zk-stack">
      <section className="zk-card zk-stack">
        <h1>{merchantMode ? 'Explorer — Merchant Mode (Offline Recovery)' : 'zkpay Explorer'}</h1>
        <p className="zk-field__hint">
          Paste any v2 payment link, payment id, order link, or address. Everything verifies locally
          in your browser against public RPCs — works even with zkpay offline.
        </p>

        <div className="zk-row">
          <TextField
            label="Payment id, checkout link, or address"
            kind="id"
            value={input}
            onChange={setInput}
            placeholder="zkpay1..."
          />
          <PasteButton
            onPasteText={(txt) => {
              setInput(txt);
              handleLookup(txt);
            }}
          />
          <Button
            variant="primary"
            onClick={() => {
              handleLookup(input);
            }}
          >
            Inspect
          </Button>
        </div>

        {lookupMsg !== null ? <Banner tone="warning" icon="alert">{lookupMsg}</Banner> : null}

        {orderIds.length > 0 ? (
          <div className="zk-stack">
            <div className="zk-row">
              <strong>Order options ({String(orderIds.length)})</strong>
              <Button
                variant="secondary"
                onClick={() => {
                  void Promise.all(
                    orderIds.map((id) => upsertWatchEntry({ id, source: 'order' })),
                  ).then(reloadWatch);
                }}
              >
                Watch all
              </Button>
            </div>
            {orderIds.map((oid) => (
              <div key={oid} className="zk-row">
                <bdi dir="ltr" className="zk-mono">{oid.slice(0, 24)}...</bdi>
                <Button
                  variant="quiet"
                  onClick={() => {
                    onNavigate(formatPayHref(`/x/${oid}`, undefined, isMirrorFragment));
                  }}
                >
                  Open record
                </Button>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <section className="zk-card zk-stack">
        <div className="zk-row">
          <h2>Local Watch List ({String(entries.length)})</h2>
          <Button
            variant="secondary"
            onClick={() => {
              onNavigate(
                formatPayHref(
                  '/x',
                  merchantMode ? undefined : { mode: 'merchant' },
                  isMirrorFragment,
                ),
              );
            }}
          >
            {merchantMode ? 'Exit Merchant Mode' : 'Open Merchant Mode'}
          </Button>
          {entries.length > 0 ? (
            <>
              <CopyButton value={exportWatchJson(entries)} label="Copy JSON export" />
              <CopyButton value={exportWatchCsv(entries)} label="Copy CSV export" />
            </>
          ) : null}
        </div>

        {entries.length === 0 ? (
          <p className="zk-field__hint">
            No watched records yet. Open any payment record and click Watch, or import a Recovery
            Kit (`ids.jsonl`), JSON, or CSV file below.
          </p>
        ) : (
          <table className="zk-table">
            <thead>
              <tr>
                <th>Ref</th>
                <th>Label</th>
                <th>Source</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                let refStr = entry.key.slice(0, 10);
                try {
                  const dec = decodeId(entry.id);
                  refStr = paymentRef(digest(dec.payload));
                } catch {
                  // Fallback to key prefix
                }
                const recordHref = formatPayHref(`/x/${entry.id}`, undefined, isMirrorFragment);
                const forwardHref = formatPayHref(
                  `/x/${entry.id}`,
                  { area: 'forward' },
                  isMirrorFragment,
                );
                return (
                  <tr key={entry.key}>
                    <td>
                      <PaymentRefText paymentRef={refStr} />
                    </td>
                    <td>{entry.label ?? '—'}</td>
                    <td>{entry.source}</td>
                    <td className="zk-row">
                      <Button
                        variant="quiet"
                        onClick={() => {
                          onNavigate(recordHref);
                        }}
                      >
                        Record
                      </Button>
                      {merchantMode ? (
                        <Button
                          variant="secondary"
                          onClick={() => {
                            onNavigate(forwardHref);
                          }}
                        >
                          Forward
                        </Button>
                      ) : null}
                      <Button
                        variant="quiet"
                        onClick={() => {
                          void removeWatchEntry(entry.key).then(reloadWatch);
                        }}
                      >
                        Remove
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}

        <Disclosure label="Import Watch List or Recovery Kit (ids.jsonl / JSON / CSV)">
          <div className="zk-stack">
            <TextField
              label="Paste JSON, CSV, or Recovery Kit ids.jsonl contents"
              value={importText}
              onChange={setImportText}
              placeholder='{"id":"zkpay1...","label":"Order 1042"}'
            />
            <div className="zk-row">
              <Button
                variant="secondary"
                onClick={() => {
                  void handleImport('jsonl');
                }}
              >
                Import Recovery Kit (ids.jsonl)
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  void handleImport('json');
                }}
              >
                Import JSON
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  void handleImport('csv');
                }}
              >
                Import CSV
              </Button>
            </div>
            {importReport !== null ? <Banner tone="info">{importReport}</Banner> : null}
          </div>
        </Disclosure>
      </section>
    </div>
  );
}

export interface ExplorerRecordProps {
  readonly idText: string;
  readonly state: PayStateParams;
  readonly locale: SupportedLocale;
  readonly isMirrorFragment: boolean;
  readonly apiBaseUrl: string | null;
  readonly pipelineOptions?: PipelineOptions;
  readonly onNavigate: (href: string) => void;
}

/**
 * Explorer Record Area (`/x/<id>`, strictly read-only, ZERO wallet-connect buttons) AND
 * separate Forward Area (`/x/<id>#area=forward`, kept off payer routes per `EXP-01`, `EXP-02`, `D-71`, `D-172`).
 */
export function ExplorerRecordScreen({
  idText,
  state,
  isMirrorFragment,
  apiBaseUrl,
  pipelineOptions,
  onNavigate,
}: ExplorerRecordProps): ReactElement {
  const strings = useUiStrings();
  const [result, setResult] = useState<PaymentPipelineResult | null>(null);
  const [watchLabel, setWatchLabel] = useState('');
  const [watchSaved, setWatchSaved] = useState(false);
  const [forwardTxHash, setForwardTxHash] = useState<string | null>(null);
  const [forwardErr, setForwardErr] = useState<string | null>(null);
  const [forwarding, setForwarding] = useState(false);

  const isForwardArea = state.area === 'forward';
  const isExportView = state.view === 'export';

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    void runPaymentPipeline(idText, {
      ...pipelineOptions,
      apiBaseUrl: pipelineOptions?.apiBaseUrl !== undefined ? pipelineOptions.apiBaseUrl : apiBaseUrl,
    }).then((res) => {
      if (!cancelled) setResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [idText, apiBaseUrl, pipelineOptions]);

  if (result === null) {
    return (
      <section className="zk-card zk-stack">
        <h1>Loading payment record...</h1>
      </section>
    );
  }

  if (!result.ok) {
    const { stop } = result;
    return (
      <StopScreen
        heading={
          stop.kind === 'anchor_failed'
            ? strings.stops.anchorFailed.heading
            : stop.kind === 'mismatch'
              ? strings.stops.addressMismatch(stop.source).heading
              : strings.stops.damaged.heading
        }
        body={
          stop.kind === 'mismatch'
            ? strings.stops.addressMismatch(stop.source).body
            : stop.kind === 'anchor_failed'
              ? stop.reason
              : strings.stops.damaged.body
        }
      />
    );
  }

  const symbol = result.display.symbol ?? 'tokens';
  const balanceAtomic = result.balances[0]?.amount ?? 0n;
  const expectedAtomic = result.decoded.terms.amount;
  const paidInFull =
    result.apiPayment?.status === 'paid' ||
    (expectedAtomic !== undefined && balanceAtomic >= expectedAtomic && expectedAtomic > 0n);

  // Human- and agent-friendly structured summary (`D-172`)
  const structuredSummary = JSON.stringify(
    {
      ref: result.paymentRef,
      digest: result.digestHex,
      family: result.decoded.familyName,
      scheme: `${result.decoded.familyName ?? 'unknown'}/${String(result.decoded.fields.scheme)}`,
      network: result.display.caip2,
      asset: result.display.caip19,
      symbol: result.display.symbol ?? null,
      expected_amount_atomic: expectedAtomic?.toString(10) ?? null,
      on_chain_balance_atomic: balanceAtomic.toString(10),
      payment_address: result.deposit.address,
      bound_destination: result.destinationFormatted,
      anchor_verified: true,
      cross_check: result.crossCheck.kind,
      rpc_source: result.activeRpcUrl ?? null,
      api_status: result.apiPayment?.status ?? null,
      settlement_status: result.apiPayment?.settlement_status ?? null,
    },
    null,
    2,
  );

  // Separate Export Record view (`EXP-01`: the ONLY explorer view with an ID QR)
  if (isExportView) {
    return (
      <section className="zk-card zk-stack">
        <h1>Export Payment Record</h1>
        <PaymentQR
          request={result.id}
          kind="uri"
          caption="zkpay v2 payment record QR (backup only — never scan as a wallet send request)"
          networkName={result.display.networkName}
        />
        <IdText id={result.id} collapsible={false} />
        <Button
          variant="secondary"
          onClick={() => {
            onNavigate(formatPayHref(`/x/${result.id}`, undefined, isMirrorFragment));
          }}
        >
          Back to Record
        </Button>
      </section>
    );
  }

  // Separate Forward Area (`EXP-02`: kept off payer routes, merchant & recovery only!)
  if (isForwardArea) {
    // Exact 50-bps ceil fee math (`D-28`, `D-139`): <= 1 base unit refused (`merchant = 0`)
    const split =
      balanceAtomic <= 1n
        ? { merchant: 0n, fee: 0n }
        : (() => {
            const fee = balanceAtomic / 200n + (balanceAtomic % 200n === 0n ? 0n : 1n);
            return { merchant: balanceAtomic - fee, fee };
          })();

    const handleEvmForward = async (): Promise<void> => {
      if (result.decoded.familyName !== 'eip155') return;
      const wallets = discoverEip6963Wallets();
      const firstWallet = wallets[0];
      if (firstWallet === undefined) {
        setForwardErr('No EVM browser wallet detected. Use the zkpay-recover CLI command below.');
        return;
      }
      setForwarding(true);
      setForwardErr(null);
      try {
        const { buildSweep } = await import('@zkpay/family-evm/sweep');
        const { address } = await connectEvmWallet(firstWallet.provider);
        const unsigned = await buildSweep(
          result.decoded,
          result.anchor,
          [result.display.assetRef],
          { sender: address, balances: { [result.display.caip19]: balanceAtomic } },
        );
        const payload = unsigned.payload as { to: Address; data: Hex };
        const chainId = Number.parseInt(result.display.caip2.split(':')[1] ?? '0', 10);
        const hash = await sendEvmSweepTx(firstWallet.provider, {
          chainId,
          from: address,
          to: payload.to,
          data: payload.data,
        });
        setForwardTxHash(hash);
      } catch (err: unknown) {
        setForwardErr(err instanceof Error ? err.message : String(err));
      } finally {
        setForwarding(false);
      }
    };

    const recoverCmd = `npx zkpay-recover sweep ${result.id} --rpc ${result.activeRpcUrl ?? '<RPC_URL>'} --key env:SWEEPER_KEY`;

    return (
      <div className="zk-stack">
        <Banner tone="info" icon="info" surface="trust">
          <strong>Merchant &amp; Recovery Forward Tool</strong> — Anyone may forward confirmed funds
          from this payment address. The immutable contract sends 99.5% strictly to the bound
          recipient address and 0.5% to the zkpay treasury. Payers never need to use this screen.
        </Banner>

        <ForwardPreview
          destination={result.destinationFormatted}
          networkName={result.display.networkName}
          lines={[
            {
              assetLabel: symbol,
              grossDisplay: `${formatExactDecimal(balanceAtomic, result.display.decimals, 2)} ${symbol}`,
              merchantDisplay: `${formatExactDecimal(split.merchant, result.display.decimals, 2)} ${symbol}`,
              feeDisplay: `${formatExactDecimal(split.fee, result.display.decimals, 2)} ${symbol}`,
              dustBlocked: balanceAtomic <= 1n,
            },
          ]}
        />

        <div className="zk-card zk-stack">
          <div className="zk-row">
            {result.decoded.familyName === 'eip155' ? (
              <Button
                variant="primary"
                busy={forwarding}
                disabled={balanceAtomic <= 1n}
                onClick={() => {
                  void handleEvmForward();
                }}
              >
                Connect wallet &amp; Forward now
              </Button>
            ) : (
              <p className="zk-field__hint">
                For {result.decoded.familyName}, forward permissionlessly via the CLI command below
                or from the Merchant Dashboard.
              </p>
            )}
            <Button
              variant="secondary"
              onClick={() => {
                onNavigate(formatPayHref(`/x/${result.id}`, undefined, isMirrorFragment));
              }}
            >
              Back to Read-Only Record
            </Button>
          </div>

          {forwardTxHash !== null ? (
            <Banner tone="success" icon="check">
              Forward transaction sent: <bdi dir="ltr" className="zk-mono">{forwardTxHash}</bdi>
            </Banner>
          ) : null}
          {forwardErr !== null ? <Banner tone="warning" icon="alert">{forwardErr}</Banner> : null}

          <Disclosure label="Recover without a browser wallet (zkpay-recover CLI)" defaultOpen={true}>
            <div className="zk-stack">
              <bdi dir="ltr" translate="no" className="zk-mono">
                {recoverCmd}
              </bdi>
              <CopyButton value={recoverCmd} label="Copy recover command" />
            </div>
          </Disclosure>
        </div>
      </div>
    );
  }

  // Record Area (`/x/<id>`): strictly read-only, ZERO wallet-connect controls (`EXP-01`, `D-172`)
  return (
    <div className="zk-stack">
      {/* 1. Payment Summary (human- & agent-friendly hierarchy) */}
      <section className="zk-card zk-stack">
        <div className="zk-row">
          <h1>Payment Record</h1>
          <NetworkBadge networkName={result.display.networkName} testnet={result.display.testnet} />
          <RouteBadge />
        </div>

        <div className="zk-row">
          <PaymentRefText paymentRef={result.paymentRef} />
          <CopyButton value={structuredSummary} label="Copy structured summary" />
          <Button
            variant="quiet"
            onClick={() => {
              onNavigate(formatPayHref(`/x/${result.id}`, { view: 'export' }, isMirrorFragment));
            }}
          >
            Export record
          </Button>
        </div>

        <AddressBlock
          address={result.deposit.address}
          networkName={result.display.networkName}
          caseSensitive={result.decoded.familyName === 'solana'}
          variant="checked"
        />

        <AddressBlock
          address={result.destinationFormatted}
          networkName={result.display.networkName}
          label="Final destination — do not send directly here"
          caseSensitive={result.destinationCaseSensitive}
          variant="checked"
          showCopyButton={false}
          note={strings.destinationDoNotSendNote}
        />

        <div className="zk-row">
          <TextField
            label="Watch list label (optional)"
            value={watchLabel}
            onChange={setWatchLabel}
            placeholder="Order 1042"
          />
          <Button
            variant="secondary"
            onClick={() => {
              void upsertWatchEntry({
                id: result.id,
                ...(watchLabel.length > 0 ? { label: watchLabel } : {}),
                source: 'record',
              }).then(() => {
                setWatchSaved(true);
              });
            }}
          >
            {watchSaved ? 'Saved to Watch List' : 'Watch'}
          </Button>
        </div>
      </section>

      {/* 2. Transfers & Balances (with RPC source named) */}
      <section className="zk-card zk-stack">
        <h2>Balances &amp; Payouts</h2>
        <span className="zk-field__hint">
          Source: {result.activeRpcUrl ?? 'Offline (no RPC configured)'}
          {result.apiPayment !== null ? ' + zkpay API' : ''}
        </span>
        <table className="zk-table">
          <thead>
            <tr>
              <th>Network</th>
              <th>Asset</th>
              <th>Waiting at payment address</th>
              <th>Expected</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{result.display.networkName}</td>
              <td>{symbol}</td>
              <td className="zk-mono">
                {formatExactDecimal(balanceAtomic, result.display.decimals, 2)} {symbol}
              </td>
              <td className="zk-mono">
                {expectedAtomic !== undefined
                  ? `${formatExactDecimal(expectedAtomic, result.display.decimals, 2)} ${symbol}`
                  : 'Reusable / open'}
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      {/* 3. Receive Card: expanded while unpaid, auto-collapsed once paid in full (`D-172`) */}
      <section className="zk-card">
        <Disclosure label="Receive card (payment QR)" defaultOpen={!paidInFull}>
          <div className="zk-stack">
            <NetworkBand assetLabel={symbol} networkName={result.display.networkName} />
            <PaymentQR
              request={
                result.paymentRequest.kind === 'uri'
                  ? result.paymentRequest.uri
                  : result.deposit.address
              }
              kind={result.paymentRequest.kind === 'uri' ? 'uri' : 'address'}
              fallbackAddress={result.deposit.address}
              caption={`Send ${symbol} on ${result.display.networkName}`}
              networkName={result.display.networkName}
            />
          </div>
        </Disclosure>
      </section>

      {/* 4. Technical Verification & Anatomy (collapsed by default per `D-172`) */}
      <section className="zk-card">
        <Disclosure
          label="Technical verification & anatomy"
          defaultOpen={state.open.includes('anatomy')}
        >
          <div className="zk-stack">
            <p className="zk-field__hint">
              Scheme: {result.decoded.familyName}/{String(result.decoded.fields.scheme)} · Anchor
              source: {result.anchor.source} · Registry spec commit:{' '}
              <bdi dir="ltr" className="zk-mono">{SPEC_REF.commit.slice(0, 12)}</bdi>
            </p>
            <div>
              <strong>Digest</strong>:{' '}
              <bdi dir="ltr" className="zk-mono">{result.digestHex}</bdi>
            </div>
            <div>
              <strong>Canonical ID</strong>:
              <IdText id={result.id} />
            </div>
            <Link
              href={`https://github.com/zkpaycc/spec/blob/${SPEC_REF.commit}/schemes/${result.decoded.familyName ?? 'unknown'}-${String(result.decoded.fields.scheme)}.json`}
              external
            >
              Inspect scheme record on GitHub
            </Link>
          </div>
        </Disclosure>
      </section>
    </div>
  );
}
