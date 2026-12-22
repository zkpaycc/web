import {
  IdError,
  decodeId,
  digest,
  digestHex,
  encodeId,
  parse,
  paymentRef,
  type Candidate,
  type SolanaReader,
  type SuiReader,
} from '@zkpay/core';
import { TOKEN_2022_PROGRAM_ID, computeSolanaFee } from '@zkpay/family-solana';
import { formatExactDecimal, type SupportedLocale } from '@zkpay/i18n';
import { SPEC_REF } from '@zkpay/registry';
import type { Payment } from '@zkpay/sdk';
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
  type ForwardSplitLine,
} from '@zkpay/ui';
import {
  CLASSIC_SPL_ATA_SIZE,
  TOKEN_2022_MIN_ATA_SIZE,
  buildCreateAtaIdempotentInstruction,
  connectEvmWallet,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  fetchSolanaAccountExists,
  fetchSolanaMinimumRent,
  kitInstructionToWire,
  sendEvmSweepTx,
  sendSolanaOperatorInstructions,
  sendSuiSweepTx,
  type KitLikeInstruction,
} from '@zkpay/wallets';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import type { Address, Hex } from 'viem';
import {
  isExplorerHistoryEnabled,
  setExplorerHistoryEnabled,
} from '../explorer/history.ts';
import {
  runPaymentPipeline,
  type PaymentPipelineResult,
  type PipelineOptions,
} from '../pipeline.ts';
import { formatPayHref, type PayStateParams } from '../router.ts';
import { createReaderForFamily, formatQuoteExpirySafe } from '../rpc.ts';
import { lookupTransaction, type TxLookupResult } from '../tx-lookup.ts';
import {
  exportWatchCsv,
  exportWatchJson,
  importWatchFile,
  listWatchEntries,
  removeWatchEntry,
  upsertWatchEntry,
  type WatchEntry,
} from '../watch-store.ts';

function bytesToHex(bytes: Uint8Array): string {
  let out = '0x';
  for (const b of bytes) {
    out += b.toString(16).padStart(2, '0');
  }
  return out;
}

export interface ExplorerHomeProps {
  readonly isMirrorFragment: boolean;
  readonly merchantMode: boolean;
  readonly apiBaseUrl?: string | null;
  readonly fetchFn?: typeof fetch;
  readonly onNavigate: (href: string) => void;
}

export function ExplorerHomeScreen({
  isMirrorFragment,
  merchantMode,
  apiBaseUrl = null,
  fetchFn = globalThis.fetch,
  onNavigate,
}: ExplorerHomeProps): ReactElement {
  const [input, setInput] = useState('');
  const [lookupMsg, setLookupMsg] = useState<string | null>(null);
  const [txLookupResult, setTxLookupResult] = useState<TxLookupResult | null>(null);
  const [txLookingUp, setTxLookingUp] = useState(false);
  const [needsZkpayInput, setNeedsZkpayInput] = useState<string | null>(null);
  const [historyOptIn, setHistoryOptIn] = useState<boolean>(() => isExplorerHistoryEnabled());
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

  const lookupViaZkpayApi = useCallback(
    async (
      cand: Extract<Candidate, { readonly kind: 'paymentRef' | 'digest' | 'shortLink' }>,
    ): Promise<void> => {
      if (apiBaseUrl === null || apiBaseUrl.length === 0) {
        setLookupMsg('zkpay API is unavailable in this build. Paste a full zkpay1... payment id instead.');
        return;
      }
      const base = apiBaseUrl.replace(/\/+$/, '');
      try {
        if (cand.kind === 'shortLink') {
          let pathname = '';
          try {
            pathname = new URL(cand.url).pathname;
          } catch {
            pathname = cand.url;
          }
          if (pathname.startsWith('/o/')) {
            const handle = pathname.slice(3).replace(/\/+$/, '');
            const res = await fetchFn(`${base}/v2/orders/${encodeURIComponent(handle)}`, {
              headers: { accept: 'application/json' },
            });
            if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
            const body = (await res.json()) as { payments?: Array<{ id?: string }> };
            const ids = (body.payments ?? [])
              .map((p) => p.id)
              .filter((x): x is string => typeof x === 'string');
            if (ids.length === 0) {
              setLookupMsg('No payments found for that order handle.');
              return;
            }
            setOrderIds(ids);
            return;
          }
          const key = pathname.startsWith('/r/')
            ? pathname.slice(3).replace(/\/+$/, '')
            : cand.url;
          const res = await fetchFn(`${base}/v2/payments/${encodeURIComponent(key)}`, {
            headers: { accept: 'application/json' },
          });
          if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
          const body = (await res.json()) as { id?: string };
          if (typeof body.id !== 'string' || body.id.length === 0) {
            setLookupMsg('Payment record not found in zkpay.');
            return;
          }
          onNavigate(formatPayHref(`/x/${body.id}`, undefined, isMirrorFragment));
          return;
        }
        const key = cand.kind === 'digest' ? cand.digest : cand.ref;
        const res = await fetchFn(`${base}/v2/payments/${encodeURIComponent(key)}`, {
          headers: { accept: 'application/json' },
        });
        if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
        const body = (await res.json()) as { id?: string };
        if (typeof body.id !== 'string' || body.id.length === 0) {
          setLookupMsg('Payment record not found in zkpay.');
          return;
        }
        onNavigate(formatPayHref(`/x/${body.id}`, undefined, isMirrorFragment));
      } catch {
        setLookupMsg("Couldn't reach zkpay to look that up. Paste the full zkpay1... payment id to inspect offline.");
      }
    },
    [apiBaseUrl, fetchFn, isMirrorFragment, onNavigate],
  );

  const handleLookup = (rawInput: string, overrideOptIn?: boolean): void => {
    const trimmed = rawInput.trim();
    if (trimmed.length === 0) return;
    setLookupMsg(null);
    setTxLookupResult(null);
    setNeedsZkpayInput(null);
    setOrderIds([]);

    const parsed = parse(trimmed);
    if (parsed.kind === 'id') {
      const canonical = encodeId(parsed.id.fields);
      onNavigate(formatPayHref(`/x/${canonical}`, undefined, isMirrorFragment));
      return;
    }
    if (parsed.kind === 'order') {
      const validIds = parsed.ids
        .filter((item): item is Exclude<typeof item, IdError> => !(item instanceof IdError))
        .map((item) => encodeId(item.fields));
      const damagedCount = parsed.ids.length - validIds.length;
      setOrderIds(validIds);
      if (damagedCount > 0) {
        setLookupMsg(
          `${String(damagedCount)} payment option(s) in this order link are damaged and could not be decoded.`,
        );
      }
      return;
    }
    if (parsed.kind === 'candidates') {
      const addrCand = parsed.items.find((c) => c.kind === 'address');
      if (addrCand !== undefined) {
        onNavigate(
          formatPayHref(
            `/x/addr/${addrCand.family}/${encodeURIComponent(addrCand.address)}`,
            undefined,
            isMirrorFragment,
          ),
        );
        return;
      }
      const reqCand = parsed.items.find((c) => c.kind === 'chainRequest');
      if (reqCand !== undefined) {
        setLookupMsg(
          `This is a chain-native payment request for ${reqCand.address}, not a zkpay payment id.`,
        );
        return;
      }
      const serverCand = parsed.items.find(
        (c): c is Extract<typeof c, { kind: 'paymentRef' | 'digest' | 'shortLink' }> =>
          c.kind === 'paymentRef' || c.kind === 'digest' || c.kind === 'shortLink',
      );
      if (serverCand !== undefined) {
        const enabled = overrideOptIn ?? historyOptIn;
        if (!enabled) {
          setNeedsZkpayInput(trimmed);
          setLookupMsg(
            'Needs zkpay to look up. This page works without zkpay, so it does not ask.',
          );
          return;
        }
        void lookupViaZkpayApi(serverCand);
        return;
      }
      const txCand = parsed.items.find((c) => c.kind === 'txHash');
      if (txCand !== undefined) {
        const enabled = overrideOptIn ?? historyOptIn;
        setTxLookingUp(true);
        void lookupTransaction(txCand.hash, {
          apiBaseUrl: enabled ? apiBaseUrl : null,
          fetchFn,
        })
          .then((res) => {
            setTxLookupResult(res);
          })
          .finally(() => {
            setTxLookingUp(false);
          });
        return;
      }
    }
    if (parsed.kind === 'error') {
      if (parsed.error.code === 'ID_TEXT_CASE') {
        setLookupMsg(
          'This payment id has mixed uppercase and lowercase characters. Copy it again from the source.',
        );
        return;
      }
      if (parsed.error.code === 'PARSE_INPUT_TOO_LONG') {
        setLookupMsg('Input is too long to inspect. Paste a single payment id, order link, or address.');
        return;
      }
    }
    setLookupMsg(
      'This id is damaged — a character was changed or lost. Copy it again from the source. Nothing was sent.',
    );
  };

  const toggleHistoryOptIn = (next: boolean): void => {
    setExplorerHistoryEnabled(next);
    setHistoryOptIn(next);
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

        <label className="zk-row">
          <input
            type="checkbox"
            checked={historyOptIn}
            onChange={(e) => {
              toggleHistoryOptIn(e.target.checked);
            }}
          />
          <span>Use zkpay for faster history</span>
        </label>
        <p className="zk-field__hint">
          {historyOptIn
            ? "Your RPC provider sees which addresses you look up. zkpay doesn't, unless you turn on faster history."
            : "Your RPC provider sees which addresses you look up. zkpay doesn't."}
        </p>

        {txLookingUp ? <p className="zk-field__hint">Inspecting transaction over public RPCs...</p> : null}

        {txLookupResult !== null ? (
          <div className="zk-stack" data-testid="explorer-tx-lookup-result" data-tx-status={txLookupResult.status}>
            <Banner
              tone={
                txLookupResult.status === 'matched'
                  ? 'success'
                  : txLookupResult.status === 'pending'
                    ? 'info'
                    : txLookupResult.status === 'failed'
                      ? 'danger'
                      : 'warning'
              }
              icon={txLookupResult.status === 'matched' ? 'check' : 'alert'}
            >
              <div className="zk-stack">
                <strong>{txLookupResult.headline}</strong>
                <span>{txLookupResult.explanation}</span>
                {txLookupResult.apiEnrichment?.paymentId !== undefined ? (
                  <Link
                    href={formatPayHref(
                      `/x/${txLookupResult.apiEnrichment.paymentId}`,
                      undefined,
                      isMirrorFragment,
                    )}
                    onClick={() => {
                      if (txLookupResult.apiEnrichment?.paymentId !== undefined) {
                        onNavigate(
                          formatPayHref(
                            `/x/${txLookupResult.apiEnrichment.paymentId}`,
                            undefined,
                            isMirrorFragment,
                          ),
                        );
                      }
                    }}
                  >
                    Open matched payment record (/x)
                  </Link>
                ) : null}
                {txLookupResult.explorerTxUrl !== undefined ? (
                  <Link href={txLookupResult.explorerTxUrl} external>
                    View transaction on block explorer
                  </Link>
                ) : null}
              </div>
            </Banner>
          </div>
        ) : null}

        {lookupMsg !== null ? (
          <Banner tone="warning" icon="alert">
            <div className="zk-row">
              <span>{lookupMsg}</span>
              {needsZkpayInput !== null ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    toggleHistoryOptIn(true);
                    handleLookup(needsZkpayInput, true);
                  }}
                >
                  Enable zkpay lookup
                </Button>
              ) : null}
            </div>
          </Banner>
        ) : null}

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
  const [historyOptIn, setHistoryOptIn] = useState<boolean>(() => isExplorerHistoryEnabled());
  const [apiHistory, setApiHistory] = useState<
    | { readonly kind: 'idle' }
    | { readonly kind: 'loading' }
    | { readonly kind: 'loaded'; readonly payment: Payment }
    | { readonly kind: 'not_found' }
    | { readonly kind: 'unreachable' }
  >({ kind: 'idle' });
  const [watchLabel, setWatchLabel] = useState('');
  const [watchSaved, setWatchSaved] = useState(false);
  const [forwardTxHash, setForwardTxHash] = useState<string | null>(null);
  const [forwardErr, setForwardErr] = useState<string | null>(null);
  const [forwarding, setForwarding] = useState(false);
  const [solanaAtaState, setSolanaAtaState] = useState<{
    readonly exists: boolean | null;
    readonly rentLamports: bigint;
  }>({ exists: null, rentLamports: 754_000n });

  const isForwardArea = state.area === 'forward';
  const isExportView = state.view === 'export';

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    void runPaymentPipeline(idText, {
      ...pipelineOptions,
      mode: 'explorer',
      apiBaseUrl: null,
    }).then((res) => {
      if (!cancelled) setResult(res);
    });
    return () => {
      cancelled = true;
    };
  }, [idText, pipelineOptions]);

  const verifiedResult = result?.ok === true ? result : null;
  const verifiedDigest = verifiedResult?.digestHex ?? null;
  const effectiveApiUrl = apiBaseUrl;

  useEffect(() => {
    if (
      verifiedResult === null ||
      verifiedResult.decoded.familyName !== 'solana' ||
      verifiedResult.decoded.terms.asset === undefined
    ) {
      setSolanaAtaState({ exists: null, rentLamports: 754_000n });
      return;
    }
    const depositAta =
      typeof verifiedResult.deposit.extras['depositAta'] === 'string'
        ? verifiedResult.deposit.extras['depositAta']
        : undefined;
    if (depositAta === undefined) return;
    const isT22 = verifiedResult.deposit.extras['tokenProgram'] === TOKEN_2022_PROGRAM_ID;
    const ataSize = isT22 ? TOKEN_2022_MIN_ATA_SIZE : CLASSIC_SPL_ATA_SIZE;
    let cancelled = false;
    const isCancelled = (): boolean => cancelled;
    const reader = pipelineOptions?.readerOverride as SolanaReader | undefined;
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const rpcUrl = verifiedResult.activeRpcUrl;

    void (async () => {
      let exists = false;
      if (reader !== undefined && typeof reader.getAccountInfo === 'function') {
        try {
          exists = (await reader.getAccountInfo(depositAta)) !== null;
        } catch {
          exists = false;
        }
      } else if (rpcUrl !== undefined) {
        try {
          exists = await fetchSolanaAccountExists(rpcUrl, depositAta, fetchFn);
        } catch {
          exists = false;
        }
      }
      let rentLamports = isT22 ? 770_000n : 754_000n;
      if (!exists && rpcUrl !== undefined) {
        try {
          rentLamports = await fetchSolanaMinimumRent(rpcUrl, ataSize, fetchFn);
        } catch {
          // Keep default rent estimate
        }
      }
      if (!isCancelled()) {
        setSolanaAtaState({ exists, rentLamports });
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [verifiedResult, pipelineOptions?.readerOverride, pipelineOptions?.fetchFn]);

  useEffect(() => {
    if (!historyOptIn || verifiedDigest === null) {
      setApiHistory({ kind: 'idle' });
      return;
    }
    if (effectiveApiUrl === null || effectiveApiUrl.length === 0) {
      setApiHistory({ kind: 'unreachable' });
      return;
    }
    let cancelled = false;
    const isCancelled = (): boolean => cancelled;
    setApiHistory({ kind: 'loading' });
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    void fetchFn(`${effectiveApiUrl.replace(/\/+$/, '')}/v2/payments/${verifiedDigest}`, {
      headers: { accept: 'application/json' },
    })
      .then(async (res) => {
        if (isCancelled()) return;
        if (res.status === 404) {
          setApiHistory({ kind: 'not_found' });
          return;
        }
        if (!res.ok) {
          setApiHistory({ kind: 'unreachable' });
          return;
        }
        const payment = (await res.json()) as Payment;
        if (!isCancelled()) {
          setApiHistory({ kind: 'loaded', payment });
        }
      })
      .catch(() => {
        if (!isCancelled()) setApiHistory({ kind: 'unreachable' });
      });
    return () => {
      cancelled = true;
    };
  }, [historyOptIn, verifiedDigest, effectiveApiUrl, pipelineOptions?.fetchFn]);

  const toggleHistoryOptIn = (next: boolean): void => {
    setExplorerHistoryEnabled(next);
    setHistoryOptIn(next);
  };

  if (result === null) {
    return (
      <section className="zk-card zk-stack">
        <h1>Loading payment record...</h1>
      </section>
    );
  }

  if (!result.ok) {
    const { stop } = result;
    if (stop.kind === 'mixed_case') {
      return (
        <StopScreen
          heading={strings.stops.mixedCase.heading}
          body={strings.stops.mixedCase.body}
        />
      );
    }
    if (
      stop.kind === 'unsupported' ||
      stop.kind === 'anchor_failed' ||
      stop.kind === 'rpc_unreachable'
    ) {
      const dec = stop.decoded;
      const dBytes = digest(dec.payload);
      const dHex = digestHex(dec.payload);
      const pRef = paymentRef(dBytes);
      const canonical = encodeId(dec.fields);
      const expiryInfo =
        dec.terms.quoteExpiry !== undefined
          ? formatQuoteExpirySafe(dec.terms.quoteExpiry)
          : null;
      return (
        <div className="zk-stack">
          <Banner tone="warning" icon="alert" surface="trust">
            <strong>
              {stop.kind === 'rpc_unreachable'
                ? `Can't reach the ${stop.display.networkName} network right now`
                : stop.kind === 'anchor_failed'
                  ? strings.stops.anchorFailed.heading
                  : strings.stops.unsupported.heading}
            </strong>{' '}
            — {stop.reason}. Payment controls are disabled; showing decoded read-only record anatomy.
          </Banner>
          <section className="zk-card zk-stack">
            <h1>Payment Record (Read-Only Anatomy)</h1>
            <PaymentRefText paymentRef={pRef} />
            <div className="zk-stack">
              <div>
                <strong>Format</strong>: <bdi dir="ltr" className="zk-mono">0x{dec.format.toString(16).padStart(2, '0')}</bdi>
              </div>
              <div>
                <strong>Family / Scheme</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">
                  {dec.familyName ?? `0x${dec.fields.family.toString(16)}`} / {String(dec.fields.scheme)}
                </bdi>{' '}
                (familyKnown: {String(dec.familyKnown)}, schemeKnown: {String(dec.schemeKnown)}, payable:{' '}
                {String(dec.payable)})
              </div>
              <div>
                <strong>Digest</strong>: <bdi dir="ltr" className="zk-mono">{dHex}</bdi>
              </div>
              <div>
                <strong>Network Ref</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">{bytesToHex(dec.fields.networkRef)}</bdi>
              </div>
              <div>
                <strong>Anchor</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">{bytesToHex(dec.fields.anchor)}</bdi>
              </div>
              <div>
                <strong>Destination</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">{bytesToHex(dec.fields.destination)}</bdi>
              </div>
              <div>
                <strong>Nonce</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">{bytesToHex(dec.fields.nonce)}</bdi>
              </div>
              {dec.terms.amount !== undefined ? (
                <div>
                  <strong>Amount (atomic)</strong>:{' '}
                  <bdi dir="ltr" className="zk-mono">{dec.terms.amount.toString(10)}</bdi>
                </div>
              ) : null}
              {expiryInfo !== null ? (
                <div>
                  <strong>Quote expiry</strong>:{' '}
                  <bdi dir="ltr" className="zk-mono">
                    {expiryInfo.iso ?? `${expiryInfo.seconds}s (beyond RFC 3339)`}
                  </bdi>
                </div>
              ) : null}
              {dec.unknownTerms.length > 0 ? (
                <div>
                  <strong>Unknown terms</strong>:{' '}
                  <bdi dir="ltr" className="zk-mono">
                    {dec.unknownTerms
                      .map(
                        (t) =>
                          `0x${t.tag.toString(16).padStart(2, '0')}(${t.mustUnderstand ? 'must-understand' : 'advisory'}:${bytesToHex(t.value)})`,
                      )
                      .join(', ')}
                  </bdi>
                </div>
              ) : null}
              <div>
                <strong>Canonical ID</strong>:
                <IdText id={canonical} />
              </div>
            </div>
          </section>
        </div>
      );
    }
    return (
      <StopScreen
        heading={
          stop.kind === 'mismatch'
            ? strings.stops.addressMismatch(stop.source).heading
            : strings.stops.damaged.heading
        }
        body={
          stop.kind === 'mismatch'
            ? strings.stops.addressMismatch(stop.source).body
            : strings.stops.damaged.body
        }
      />
    );
  }

  const isUnlistedToken = result.display.symbol === undefined && result.decoded.terms.asset !== undefined;
  const symbol = result.display.symbol ?? (isUnlistedToken ? 'base units' : 'native');
  const balanceAtomic = result.balances.reduce((acc, b) => acc + b.amount, 0n);
  const expectedAtomic = result.decoded.terms.amount;
  const quoteExpiryInfo =
    result.decoded.terms.quoteExpiry !== undefined
      ? formatQuoteExpirySafe(result.decoded.terms.quoteExpiry)
      : null;
  const optInApiPayment = apiHistory.kind === 'loaded' ? apiHistory.payment : null;
  const paidInFull =
    optInApiPayment?.status === 'paid' ||
    (expectedAtomic !== undefined && balanceAtomic >= expectedAtomic && expectedAtomic > 0n);

  const structuredSummary = JSON.stringify(
    {
      ref: result.paymentRef,
      digest: result.digestHex,
      format: result.decoded.format,
      family: result.decoded.familyName,
      family_known: result.decoded.familyKnown,
      scheme: `${result.decoded.familyName ?? 'unknown'}/${String(result.decoded.fields.scheme)}`,
      scheme_known: result.decoded.schemeKnown,
      payable: result.decoded.payable,
      network: result.display.caip2,
      network_ref_hex: bytesToHex(result.decoded.fields.networkRef),
      anchor_hex: bytesToHex(result.decoded.fields.anchor),
      nonce_hex: bytesToHex(result.decoded.fields.nonce),
      asset: result.display.caip19,
      symbol: result.display.symbol ?? null,
      expected_amount_atomic: expectedAtomic?.toString(10) ?? null,
      quote_expiry: quoteExpiryInfo?.iso ?? null,
      quote_expiry_seconds: quoteExpiryInfo?.seconds ?? null,
      unknown_terms: result.decoded.unknownTerms.map((t) => ({
        tag: `0x${t.tag.toString(16).padStart(2, '0')}`,
        must_understand: t.mustUnderstand,
        value_hex: bytesToHex(t.value),
      })),
      on_chain_balance_atomic: balanceAtomic.toString(10),
      balance_forms: result.balances.map((b) => ({
        form: b.form ?? 'balance',
        amount_atomic: b.amount.toString(10),
        account: b.account ?? null,
      })),
      payment_address: result.deposit.address,
      bound_destination: result.destinationFormatted,
      anchor_verified: true,
      cross_check: result.crossCheck.kind,
      rpc_source: result.activeRpcUrl ?? null,
      api_status: optInApiPayment?.status ?? null,
      settlement_status: optInApiPayment?.settlement_status ?? null,
    },
    null,
    2,
  );

  // Separate Export Record view (`EXP-01`: the ONLY explorer view with an ID QR — uppercase alphanumeric per SPEC.md §6)
  if (isExportView) {
    return (
      <section className="zk-card zk-stack">
        <h1>Export Payment Record</h1>
        <PaymentQR
          request={result.id.toUpperCase()}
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

  // Separate Forward Area (`EXP-02`, `EXP-04`, `EXP-07`: kept off payer routes, merchant & recovery only!)
  if (isForwardArea) {
    const compute50BpsSplit = (amt: bigint): { readonly merchant: bigint; readonly fee: bigint } => {
      if (amt <= 1n) return { merchant: 0n, fee: 0n };
      const fee = amt / 200n + (amt % 200n === 0n ? 0n : 1n);
      return { merchant: amt - fee, fee };
    };

    const forwardLines: ForwardSplitLine[] =
      result.decoded.familyName === 'sui' && result.balances.length > 0
        ? result.balances.map((bal) => {
            const legSplit = compute50BpsSplit(bal.amount);
            const formLabel =
              bal.form === 'coin-objects'
                ? `${symbol} (coin-objects / sweep_coins)`
                : bal.form === 'address-balance'
                  ? `${symbol} (address-balance / sweep_balance)`
                  : symbol;
            return {
              assetLabel: formLabel,
              grossDisplay: `${formatExactDecimal(bal.amount, result.display.decimals, 2)} ${symbol}`,
              merchantDisplay: `${formatExactDecimal(legSplit.merchant, result.display.decimals, 2)} ${symbol}`,
              feeDisplay: `${formatExactDecimal(legSplit.fee, result.display.decimals, 2)} ${symbol}`,
              dustBlocked: bal.amount <= 1n,
            };
          })
        : (() => {
            const split =
              result.decoded.familyName === 'solana'
                ? computeSolanaFee(balanceAtomic)
                : compute50BpsSplit(balanceAtomic);
            return [
              {
                assetLabel: symbol,
                grossDisplay: `${formatExactDecimal(balanceAtomic, result.display.decimals, 2)} ${symbol}`,
                merchantDisplay: `${formatExactDecimal(split.merchant, result.display.decimals, 2)} ${symbol}`,
                feeDisplay: `${formatExactDecimal(split.fee, result.display.decimals, 2)} ${symbol}`,
                dustBlocked: balanceAtomic <= 1n,
              },
            ];
          })();

    const hasForwardableBalance =
      result.decoded.familyName === 'sui'
        ? result.balances.some((b) => b.amount > 1n)
        : balanceAtomic > 1n;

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

    const handleSolanaForward = async (): Promise<void> => {
      if (result.decoded.familyName !== 'solana') return;
      const wallets = discoverSolanaWallets();
      const firstWallet = wallets[0];
      if (firstWallet === undefined) {
        setForwardErr('No Solana browser wallet detected. Use the zkpay-recover CLI command below.');
        return;
      }
      const rpcUrl = result.activeRpcUrl;
      if (rpcUrl === undefined) {
        setForwardErr('No Solana RPC configured.');
        return;
      }
      setForwarding(true);
      setForwardErr(null);
      try {
        const { buildSweep } = await import('@zkpay/family-solana/sweep');
        const { publicKey } = await firstWallet.connect();
        const sender = publicKey.toBase58();
        const unsigned = buildSweep(result.decoded, result.anchor, [result.display.assetRef], {
          sender,
          assetDetails: [{ asset: result.display.assetRef, amount: balanceAtomic }],
        });
        const payload = unsigned.payload as { readonly instructions: readonly KitLikeInstruction[] };
        const wireInstructions = payload.instructions.map(kitInstructionToWire);
        const chain = result.display.testnet ? 'solana:devnet' : 'solana:mainnet';
        const sig = await sendSolanaOperatorInstructions({
          wallet: firstWallet,
          rpcUrl,
          chain,
          feePayer: sender,
          instructions: wireInstructions,
          requireV0: true,
          ...(pipelineOptions?.fetchFn !== undefined ? { fetchFn: pipelineOptions.fetchFn } : {}),
        });
        setForwardTxHash(sig);
      } catch (err: unknown) {
        setForwardErr(err instanceof Error ? err.message : String(err));
      } finally {
        setForwarding(false);
      }
    };

    const handleSolanaCreateAta = async (): Promise<void> => {
      if (result.decoded.familyName !== 'solana' || result.decoded.terms.asset === undefined) return;
      const wallets = discoverSolanaWallets();
      const firstWallet = wallets[0];
      if (firstWallet === undefined) {
        setForwardErr('No Solana browser wallet detected.');
        return;
      }
      const rpcUrl = result.activeRpcUrl;
      const depositAta =
        typeof result.deposit.extras['depositAta'] === 'string'
          ? result.deposit.extras['depositAta']
          : undefined;
      const mint =
        typeof result.deposit.extras['mint'] === 'string'
          ? result.deposit.extras['mint']
          : undefined;
      const tokenProgramId =
        typeof result.deposit.extras['tokenProgram'] === 'string'
          ? result.deposit.extras['tokenProgram']
          : undefined;
      if (rpcUrl === undefined || depositAta === undefined || mint === undefined || tokenProgramId === undefined) {
        setForwardErr('Unable to derive Solana token account parameters.');
        return;
      }
      setForwarding(true);
      setForwardErr(null);
      try {
        const { publicKey } = await firstWallet.connect();
        const sender = publicKey.toBase58();
        const ix = buildCreateAtaIdempotentInstruction({
          payer: sender,
          ata: depositAta,
          owner: result.deposit.address,
          mint,
          tokenProgramId,
        });
        const chain = result.display.testnet ? 'solana:devnet' : 'solana:mainnet';
        const sig = await sendSolanaOperatorInstructions({
          wallet: firstWallet,
          rpcUrl,
          chain,
          feePayer: sender,
          instructions: [ix],
          ...(pipelineOptions?.fetchFn !== undefined ? { fetchFn: pipelineOptions.fetchFn } : {}),
        });
        setForwardTxHash(sig);
        setSolanaAtaState((prev) => ({ ...prev, exists: true }));
      } catch (err: unknown) {
        setForwardErr(err instanceof Error ? err.message : String(err));
      } finally {
        setForwarding(false);
      }
    };

    const handleSuiForward = async (): Promise<void> => {
      if (result.decoded.familyName !== 'sui') return;
      const wallets = discoverSuiWallets();
      const firstWallet = wallets[0];
      if (firstWallet === undefined) {
        setForwardErr('No Sui browser wallet detected. Use the zkpay-recover CLI command below.');
        return;
      }
      setForwarding(true);
      setForwardErr(null);
      try {
        const { buildSweep } = await import('@zkpay/family-sui/sweep');
        const accounts = await firstWallet.connect();
        const sender = accounts[0]?.address;
        if (sender === undefined) {
          throw new Error(`${firstWallet.name} returned no Sui account`);
        }
        const suiReader =
          (pipelineOptions?.readerOverride as SuiReader | undefined) ??
          (result.activeRpcUrl !== undefined
            ? (createReaderForFamily('sui', result.activeRpcUrl) as SuiReader)
            : undefined);
        const addressBal =
          result.balances.find((b) => b.form === 'address-balance')?.amount ?? 0n;
        const unsigned = await buildSweep(result.decoded, result.anchor, [result.display.assetRef], {
          sender,
          ...(suiReader !== undefined ? { reader: suiReader } : {}),
          addressBalancesByAsset: { [result.display.caip19]: addressBal },
        });
        const payload = unsigned.payload as { readonly transaction: unknown };
        const txDigest = await sendSuiSweepTx({
          wallet: firstWallet,
          chain: result.display.caip2,
          address: sender,
          transaction: payload.transaction,
        });
        setForwardTxHash(txDigest);
      } catch (err: unknown) {
        setForwardErr(err instanceof Error ? err.message : String(err));
      } finally {
        setForwarding(false);
      }
    };

    const recoverCmd = `npx zkpay-recover sweep ${result.id} --rpc ${result.activeRpcUrl ?? '<RPC_URL>'} --key env:SWEEPER_KEY`;

    return (
      <div className="zk-stack">
        <div data-testid="explorer-forward-header" data-source="local">
          <Banner tone="info" icon="info" surface="trust">
            <strong>Merchant &amp; Recovery Forward Tool</strong> — Anyone may forward confirmed funds
            from this payment address. The immutable contract sends 99.5% strictly to the bound
            recipient address and 0.5% to the zkpay treasury. Payers never need to use this screen.
          </Banner>
        </div>

        <div data-testid="explorer-forward-summary-sheet" data-source="local">
          <ForwardPreview
            destination={result.destinationFormatted}
            networkName={result.display.networkName}
            lines={forwardLines}
          />
        </div>

        <div className="zk-card zk-stack">
          <div className="zk-row" data-testid="explorer-forward-asset-actions" data-source="local">
            {result.decoded.familyName === 'eip155' ? (
              <Button
                variant="primary"
                busy={forwarding}
                disabled={!hasForwardableBalance}
                onClick={() => {
                  void handleEvmForward();
                }}
              >
                Connect wallet &amp; Forward now
              </Button>
            ) : result.decoded.familyName === 'solana' ? (
              <>
                <Button
                  variant="primary"
                  busy={forwarding}
                  disabled={!hasForwardableBalance}
                  onClick={() => {
                    void handleSolanaForward();
                  }}
                >
                  Connect Solana wallet &amp; Forward now
                </Button>
                {result.decoded.terms.asset !== undefined && solanaAtaState.exists === false ? (
                  <Button
                    variant="secondary"
                    busy={forwarding}
                    onClick={() => {
                      void handleSolanaCreateAta();
                    }}
                  >
                    Create the payment address&apos;s token account (~
                    {formatExactDecimal(solanaAtaState.rentLamports, 9, 5)} SOL rent)
                  </Button>
                ) : null}
              </>
            ) : result.decoded.familyName === 'sui' ? (
              <Button
                variant="primary"
                busy={forwarding}
                disabled={!hasForwardableBalance}
                onClick={() => {
                  void handleSuiForward();
                }}
              >
                Connect Sui wallet &amp; Forward now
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

          <div data-testid="explorer-forward-recovery-panel" data-source="local">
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
      </div>
    );
  }

  const apiKnownTransfers =
    optInApiPayment?.transfers.filter((t) => t.match !== 'unknown_asset') ?? [];
  const apiUnknownTokenTransfers =
    optInApiPayment?.transfers.filter((t) => t.match === 'unknown_asset') ?? [];
  const apiSettlements = optInApiPayment?.settlements ?? [];

  return (
    <div className="zk-stack">
      <section className="zk-card zk-stack" data-testid="explorer-record-summary" data-source="local">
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

        <div data-testid="explorer-record-payment-address" data-source="local">
          <AddressBlock
            address={result.deposit.address}
            networkName={result.display.networkName}
            caseSensitive={result.decoded.familyName === 'solana'}
            variant="checked"
          />
        </div>

        <div data-testid="explorer-record-bound-destination" data-source="local">
          <AddressBlock
            address={result.destinationFormatted}
            networkName={result.display.networkName}
            label="Final destination — do not send directly here"
            caseSensitive={result.destinationCaseSensitive}
            variant="checked"
            showCopyButton={false}
            note={strings.destinationDoNotSendNote}
          />
        </div>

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

      <section className="zk-card zk-stack" data-testid="explorer-record-balances" data-source="local">
        <h2>Balances &amp; Payouts</h2>
        <span className="zk-field__hint">
          Source: {result.activeRpcUrl ?? 'Offline (no RPC configured)'}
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
            {result.decoded.familyName === 'sui' && result.balances.length > 0 ? (
              <>
                {result.balances.map((bal, idx) => {
                  const formLabel =
                    bal.form === 'coin-objects'
                      ? `${symbol} (Coin objects)`
                      : bal.form === 'address-balance'
                        ? `${symbol} (Address balance)`
                        : symbol;
                  return (
                    <tr
                      key={`${bal.asset.caip19}-${bal.form ?? String(idx)}`}
                      data-source="local"
                      data-balance-form={bal.form ?? 'balance'}
                    >
                      <td>{result.display.networkName}</td>
                      <td>{formLabel}</td>
                      <td className="zk-mono">
                        {formatExactDecimal(bal.amount, result.display.decimals, 2)} {symbol}
                      </td>
                      <td className="zk-mono">
                        {idx === 0
                          ? expectedAtomic !== undefined
                            ? `${formatExactDecimal(expectedAtomic, result.display.decimals, 2)} ${symbol}`
                            : 'Reusable / open'
                          : '—'}
                      </td>
                    </tr>
                  );
                })}
                <tr data-source="local" data-balance-form="total">
                  <td>{result.display.networkName}</td>
                  <td>
                    <strong>{symbol} (Total)</strong>
                  </td>
                  <td className="zk-mono">
                    <strong>
                      {formatExactDecimal(balanceAtomic, result.display.decimals, 2)} {symbol}
                    </strong>
                  </td>
                  <td className="zk-mono">
                    {expectedAtomic !== undefined
                      ? `${formatExactDecimal(expectedAtomic, result.display.decimals, 2)} ${symbol}`
                      : 'Reusable / open'}
                  </td>
                </tr>
              </>
            ) : (
              <tr data-source="local">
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
            )}
          </tbody>
        </table>
      </section>

      <section className="zk-card zk-stack" data-testid="explorer-record-history" data-source="local">
        <div className="zk-row">
          <h2>History</h2>
          <label className="zk-row">
            <input
              type="checkbox"
              checked={historyOptIn}
              onChange={(e) => {
                toggleHistoryOptIn(e.target.checked);
              }}
            />
            <span>Use zkpay for faster history</span>
          </label>
        </div>
        <p className="zk-field__hint">
          {historyOptIn
            ? "Your RPC provider sees which addresses you look up. zkpay doesn't, unless you turn on faster history."
            : "Your RPC provider sees which addresses you look up. zkpay doesn't."}
        </p>

        <div data-source="local">
          <p className="zk-field__hint">
            On-chain balance from {result.activeRpcUrl ?? 'local RPC'}:{' '}
            <bdi dir="ltr" className="zk-mono">
              {formatExactDecimal(balanceAtomic, result.display.decimals, 2)} {symbol}
            </bdi>
          </p>
        </div>

        {historyOptIn ? (
          <div className="zk-stack" data-source="api" data-testid="explorer-record-api-history">
            {apiHistory.kind === 'loading' ? (
              <p className="zk-field__hint">Loading faster history from zkpay...</p>
            ) : apiHistory.kind === 'unreachable' ? (
              <Banner tone="info" icon="info">
                Couldn&apos;t reach zkpay for faster history. Showing on-chain data only.
              </Banner>
            ) : apiHistory.kind === 'not_found' ? (
              <p className="zk-field__hint">Not registered with zkpay (no records from zkpay).</p>
            ) : optInApiPayment !== null ? (
              <div className="zk-stack">
                {apiKnownTransfers.length > 0 ? (
                  <div className="zk-stack">
                    <h3>Transfers (from zkpay)</h3>
                    <table className="zk-table">
                      <thead>
                        <tr>
                          <th>Amount</th>
                          <th>Asset</th>
                          <th>Match</th>
                          <th>Status</th>
                          <th>Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {apiKnownTransfers.map((t, idx) => (
                          <tr key={`${t.tx_hash}-${String(idx)}`} data-source="api">
                            <td className="zk-mono">{t.amount}</td>
                            <td className="zk-mono">{t.asset}</td>
                            <td>{t.match}</td>
                            <td>{t.status}</td>
                            <td>from zkpay</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {apiSettlements.length > 0 ? (
                  <div className="zk-stack">
                    <h3>Settlements (from zkpay)</h3>
                    <table className="zk-table">
                      <thead>
                        <tr>
                          <th>Kind</th>
                          <th>To recipient</th>
                          <th>Fee</th>
                          <th>Tx</th>
                          <th>Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {apiSettlements.map((s, idx) => (
                          <tr key={`${s.tx_hash}-${String(idx)}`} data-source="api">
                            <td>{s.kind}</td>
                            <td className="zk-mono">{s.merchant_amount}</td>
                            <td className="zk-mono">{s.fee_amount}</td>
                            <td className="zk-mono">{s.tx_hash.slice(0, 12)}...</td>
                            <td>from zkpay</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                {apiUnknownTokenTransfers.length > 0 ? (
                  <div className="zk-stack" data-source="api" data-testid="explorer-record-unknown-tokens">
                    <Disclosure label={`Unknown tokens (${String(apiUnknownTokenTransfers.length)})`} defaultOpen={true}>
                      <table className="zk-table">
                        <thead>
                          <tr>
                            <th>Token</th>
                            <th>Atomic amount</th>
                            <th>Source</th>
                          </tr>
                        </thead>
                        <tbody>
                          {apiUnknownTokenTransfers.map((t, idx) => (
                            <tr key={`${t.tx_hash}-${String(idx)}`} data-source="api">
                              <td className="zk-mono">Unknown token {t.asset}</td>
                              <td className="zk-mono">{t.amount}</td>
                              <td>from zkpay</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </Disclosure>
                  </div>
                ) : null}

                {apiKnownTransfers.length === 0 &&
                apiSettlements.length === 0 &&
                apiUnknownTokenTransfers.length === 0 ? (
                  <p className="zk-field__hint">No transfers recorded yet (from zkpay).</p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      <div data-testid="explorer-record-receive-card" data-source="local">
        {result.decoded.payable ? (
          <section className="zk-card">
            <Disclosure label="Receive card (payment QR)" defaultOpen={!paidInFull}>
              <div className="zk-stack">
                <NetworkBand assetLabel={symbol} networkName={result.display.networkName} />
                {result.decoded.familyName === 'solana' &&
                result.decoded.terms.asset === undefined &&
                balanceAtomic === 0n ? (
                  <p className="zk-field__hint">
                    This address is empty right now, so a SOL payment must be at least 0.00033 SOL.
                    A smaller one fails in your wallet and nothing is lost.
                  </p>
                ) : null}
                {result.decoded.familyName === 'solana' &&
                result.decoded.terms.asset !== undefined &&
                solanaAtaState.exists === false ? (
                  <Banner tone="info" icon="info">
                    Not ready for token payments from exchanges yet. Pay from a wallet on the
                    checkout page.
                  </Banner>
                ) : null}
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
        ) : (
          <Banner tone="warning" icon="alert" surface="trust">
            This payment record contains unknown must-understand term(s) (
            {result.decoded.unknownTerms
              .filter((t) => t.mustUnderstand)
              .map((t) => `0x${t.tag.toString(16).padStart(2, '0')}`)
              .join(', ')}
            ). New payment QR controls are hidden, while balances and recovery forwarding remain
            available.
          </Banner>
        )}
      </div>

      <section className="zk-card" data-testid="explorer-record-anatomy" data-source="local">
        <Disclosure
          label="Technical verification & anatomy"
          defaultOpen={state.open.includes('anatomy')}
        >
          <div className="zk-stack">
            <p className="zk-field__hint">
              Format: 0x{result.decoded.format.toString(16).padStart(2, '0')} · Scheme:{' '}
              {result.decoded.familyName}/{String(result.decoded.fields.scheme)} · Payable:{' '}
              {String(result.decoded.payable)} · Anchor source: {result.anchor.source} · Registry
              spec commit: <bdi dir="ltr" className="zk-mono">{SPEC_REF.commit.slice(0, 12)}</bdi>
            </p>
            <div>
              <strong>Digest</strong>:{' '}
              <bdi dir="ltr" className="zk-mono">{result.digestHex}</bdi>
            </div>
            <div>
              <strong>Network Ref</strong>:{' '}
              <bdi dir="ltr" className="zk-mono">{bytesToHex(result.decoded.fields.networkRef)}</bdi>
            </div>
            <div>
              <strong>Anchor</strong>:{' '}
              <bdi dir="ltr" className="zk-mono">{bytesToHex(result.decoded.fields.anchor)}</bdi>
            </div>
            <div>
              <strong>Nonce</strong>:{' '}
              <bdi dir="ltr" className="zk-mono">{bytesToHex(result.decoded.fields.nonce)}</bdi>
            </div>
            {result.decoded.familyName === 'solana' ? (
              <div className="zk-stack" data-testid="explorer-record-anchor-details" data-source="local">
                <strong>Solana anchor verification (ProgramData)</strong>
                <div>
                  Program ID:{' '}
                  <bdi dir="ltr" className="zk-mono">
                    {typeof result.anchor.constants['programId'] === 'string'
                      ? result.anchor.constants['programId']
                      : bytesToHex(result.decoded.fields.anchor)}
                  </bdi>
                </div>
                {typeof result.anchor.constants['programData'] === 'string' ? (
                  <div>
                    ProgramData:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      {result.anchor.constants['programData']}
                    </bdi>
                  </div>
                ) : null}
                <div>Upgrade authority: no upgrade authority (immutable)</div>
                {typeof result.anchor.constants['programHash'] === 'string' ? (
                  <div>
                    Program hash:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      {result.anchor.constants['programHash']}
                    </bdi>
                  </div>
                ) : null}
                {typeof result.anchor.constants['deploySlot'] === 'string' ? (
                  <div>
                    Deploy slot:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      {result.anchor.constants['deploySlot']}
                    </bdi>
                  </div>
                ) : null}
                {typeof result.anchor.constants['programId'] === 'string' ? (
                  <p className="zk-field__hint">
                    Repeat independently:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      solana program show {result.anchor.constants['programId']}
                    </bdi>
                    {' · '}
                    <bdi dir="ltr" className="zk-mono">
                      solana-verify get-program-hash {result.anchor.constants['programId']}
                    </bdi>
                    {' · '}
                    <bdi dir="ltr" className="zk-mono">
                      solana genesis-hash
                    </bdi>
                  </p>
                ) : null}
              </div>
            ) : result.decoded.familyName === 'sui' ? (
              <div className="zk-stack" data-testid="explorer-record-anchor-details" data-source="local">
                <strong>Sui anchor verification (immutable package)</strong>
                {typeof result.anchor.constants['packageId'] === 'string' ? (
                  <div>
                    Package ID:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      {result.anchor.constants['packageId']}
                    </bdi>
                  </div>
                ) : null}
                {typeof result.anchor.constants['registryId'] === 'string' ? (
                  <div>
                    Registry ID:{' '}
                    <bdi dir="ltr" className="zk-mono">
                      {result.anchor.constants['registryId']}
                    </bdi>
                  </div>
                ) : null}
                <div>UpgradeCap: none (immutable package bytecode verified)</div>
              </div>
            ) : null}
            {quoteExpiryInfo !== null ? (
              <div>
                <strong>Quote expiry (advisory)</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">
                  {quoteExpiryInfo.iso ?? `${quoteExpiryInfo.seconds}s (beyond RFC 3339)`}
                </bdi>
              </div>
            ) : null}
            {result.decoded.unknownTerms.length > 0 ? (
              <div>
                <strong>Unknown terms</strong>:{' '}
                <bdi dir="ltr" className="zk-mono">
                  {result.decoded.unknownTerms
                    .map(
                      (t) =>
                        `0x${t.tag.toString(16).padStart(2, '0')}(${t.mustUnderstand ? 'must-understand' : 'advisory'}:${bytesToHex(t.value)})`,
                    )
                    .join(', ')}
                </bdi>
              </div>
            ) : null}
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
