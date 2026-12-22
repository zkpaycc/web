import { digest, type SolanaReader } from '@zkpay/core';
import {
  TOKEN_2022_PROGRAM_ID,
  computeFreshDestinationMinimum,
  formatSolanaAddress,
} from '@zkpay/family-solana';
import { SUI_NATIVE_COIN_TYPE } from '@zkpay/family-sui';
import { formatDisplayAmount, formatExactDecimal, validateReturnUrl, type SupportedLocale } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import {
  AddressBlock,
  AmountBlock,
  ArrivalsList,
  AssetLine,
  Banner,
  Button,
  CopyButton,
  Link,
  NetworkBadge,
  NetworkBand,
  PaymentDetailsDrawer,
  PaymentQR,
  StateCard,
  StatusTimeline,
  StopScreen,
  Tabs,
  WarningBanner,
  useAnnounce,
  useUiStrings,
  type TimelineStep,
} from '@zkpay/ui';
import {
  CLASSIC_SPL_ATA_SIZE,
  TOKEN_2022_MIN_ATA_SIZE,
  connectEvmWallet,
  discoverEip6963Wallets,
  discoverSolanaWallets,
  discoverSuiWallets,
  fetchSolanaAccountExists,
  fetchSolanaMinimumRent,
  fetchSolanaMintInfo,
  sendEvmPayerTransfer,
  sendSolanaPayerTransfer,
  sendSuiPayerTransfer,
  type DetectedEvmWallet,
  type SolanaWalletAdapter,
  type SuiWalletAdapter,
} from '@zkpay/wallets';
import { useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type { Address } from 'viem';
import { isHosted } from '../buildMode.ts';
import { ProblemSolverDialog } from '../components/ProblemSolverDialog.tsx';
import {
  runPaymentPipeline,
  type PaymentPipelineResult,
  type PipelineOptions,
  type VerifiedPaymentPipelineResult,
} from '../pipeline.ts';
import { formatPayHref } from '../router.ts';
import { formatQuoteExpirySafe } from '../rpc.ts';

const DEFAULT_SOLANA_EMPTY_RENT_LAMPORTS = 329_600n;
const DEFAULT_SOLANA_CLASSIC_ATA_RENT_LAMPORTS = 754_000n;
const DEFAULT_SOLANA_T22_ATA_RENT_LAMPORTS = 770_000n;

function formatSolLamportsCeil(lamports: bigint, decimals = 7): string {
  const factor = 10n ** BigInt(9 - decimals);
  const rounded = (lamports + factor - 1n) / factor;
  return formatExactDecimal(rounded * factor, 9, Math.min(5, decimals));
}

const EXCHANGES = ['Binance', 'Coinbase', 'OKX', 'Bybit', 'Kraken', 'Other'] as const;
type ExchangeChoice = (typeof EXCHANGES)[number];

export interface CheckoutScreenProps {
  readonly idText: string;
  readonly locale: SupportedLocale;
  readonly isMirrorFragment: boolean;
  readonly apiBaseUrl: string | null;
  /** Optional Cloudflare Workers Durable Object WebSocket base URL (`wss://realtime.zkpay.cc`). */
  readonly realtimeBaseUrl?: string | null;
  readonly pipelineOptions?: PipelineOptions;
  readonly onOpenRpcPicker?: (caip2: string, networkName: string) => void;
  readonly onNavigate?: (href: string) => void;
}

function shortAddr(addr: string): string {
  return addr.length > 14 ? `${addr.slice(0, 6)}...${addr.slice(-4)}` : addr;
}

function deriveStatusSteps(
  status: string,
  settled: boolean,
): readonly TimelineStep[] {
  const isPaidStatus =
    status === 'paid' || status === 'paid_within_tolerance' || status === 'paid_late';
  const rank =
    status === 'waiting' || status === 'arrivals'
      ? 0
      : status === 'seen' ||
          status === 'partial' ||
          status === 'below_minimum' ||
          status === 'wrong_asset' ||
          status === 'wrong_network'
        ? 1
        : status === 'confirming' || status === 'held'
          ? 2
          : isPaidStatus
            ? settled
              ? 4
              : 3
            : 1;

  const make = (
    idx: number,
    id: TimelineStep['id'],
    label: string,
  ): TimelineStep => ({
    id,
    label,
    state: idx < rank ? 'done' : idx === rank ? 'current' : 'upcoming',
  });

  return [
    make(0, 'waiting', 'Waiting for your payment'),
    make(1, 'seen', 'Payment seen on the network'),
    make(2, 'confirming', 'Confirming'),
    make(3, 'received', 'Paid'),
    make(4, 'sent', 'Sent to the recipient'),
  ];
}

export function CheckoutScreen({
  idText,
  locale,
  isMirrorFragment,
  apiBaseUrl,
  realtimeBaseUrl = null,
  pipelineOptions,
  onOpenRpcPicker,
  onNavigate,
}: CheckoutScreenProps): ReactElement {
  const strings = useUiStrings();
  const announce = useAnnounce();
  const prevStatusRef = useRef<string | null>(null);
  const [result, setResult] = useState<PaymentPipelineResult | null>(null);
  const [livePayment, setLivePayment] = useState<Payment | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [problemOpen, setProblemOpen] = useState(false);
  const [solanaTxReqUri, setSolanaTxReqUri] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'wallet' | 'scan' | 'exchange'>('scan');
  const [exchange, setExchange] = useState<ExchangeChoice>('Binance');
  const [detectedEvmWallets, setDetectedEvmWallets] = useState<readonly DetectedEvmWallet[]>([]);
  const [detectedSolanaWallets, setDetectedSolanaWallets] = useState<readonly SolanaWalletAdapter[]>([]);
  const [detectedSuiWallets, setDetectedSuiWallets] = useState<readonly SuiWalletAdapter[]>([]);
  const [solanaState, setSolanaState] = useState<{
    readonly nativeMinLamports?: bigint;
    readonly destinationEmpty?: boolean;
    readonly ataExists?: boolean;
    readonly ataRentLamports?: bigint;
  }>({});
  const [txHash, setTxHash] = useState<string | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [prefundStatus, setPrefundStatus] = useState<'idle' | 'requesting' | 'ready' | 'unavailable'>('idle');

  useEffect(() => {
    const evmWallets = discoverEip6963Wallets();
    const solWallets = discoverSolanaWallets();
    const suiWallets = discoverSuiWallets();
    setDetectedEvmWallets(evmWallets);
    setDetectedSolanaWallets(solWallets);
    setDetectedSuiWallets(suiWallets);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setLivePayment(null);
    void runPaymentPipeline(idText, {
      ...pipelineOptions,
      apiBaseUrl: pipelineOptions?.apiBaseUrl !== undefined ? pipelineOptions.apiBaseUrl : apiBaseUrl,
    }).then((res) => {
      if (cancelled) return;
      setResult(res);
      if (res.ok && res.apiPayment !== null) {
        setLivePayment(res.apiPayment);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [idText, apiBaseUrl, pipelineOptions]);

  // Live realtime updates via Cloudflare DO WebSocket Hibernation + ETag/304 polling fallback (`PAY-05`).
  // Strictly skipped on offline mirrors (`apiBaseUrl === null`, `TEST-04`).
  const liveDigest = result?.ok === true ? result.digestHex : null;
  const terminalReached =
    livePayment !== null &&
    (livePayment.status === 'paid' ||
      livePayment.status === 'paid_within_tolerance' ||
      livePayment.status === 'paid_late') &&
    (livePayment.settlement_status === 'forwarded' || livePayment.settlement_status === 'settled');

  useEffect(() => {
    if (liveDigest === null || apiBaseUrl === null || apiBaseUrl.length === 0 || terminalReached) {
      return;
    }

    let cancelled = false;
    let ws: WebSocket | null = null;
    let wsConnected = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let pingTimer: ReturnType<typeof setInterval> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let lastEtag: string | null = null;

    const apiClean = apiBaseUrl.replace(/\/+$/, '');
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const isCancelled = (): boolean => cancelled;

    const pollOnce = async (): Promise<void> => {
      if (isCancelled()) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      try {
        const headers: Record<string, string> = {};
        if (lastEtag !== null) {
          headers['if-none-match'] = lastEtag;
        }
        const resp = await fetchFn(`${apiClean}/v2/payments/${liveDigest}`, { headers });
        if (isCancelled()) return;
        if (resp.status === 304) return;
        if (!resp.ok) return;
        const nextEtag = resp.headers.get('etag');
        if (nextEtag !== null) lastEtag = nextEtag;
        const body = (await resp.json()) as Payment;
        if (!isCancelled() && typeof body.digest === 'string') {
          setLivePayment(body);
        }
      } catch {
        // Silent retry on next poll interval
      }
    };

    const startFallbackPoll = (): void => {
      if (pollTimer !== undefined) return;
      pollTimer = setInterval(() => {
        if (!wsConnected) {
          void pollOnce();
        }
      }, 5_000);
    };

    const stopFallbackPoll = (): void => {
      if (pollTimer !== undefined) {
        clearInterval(pollTimer);
        pollTimer = undefined;
      }
    };

    const clearPing = (): void => {
      if (pingTimer !== undefined) {
        clearInterval(pingTimer);
        pingTimer = undefined;
      }
    };

    const wsBase =
      realtimeBaseUrl !== null && realtimeBaseUrl.length > 0
        ? realtimeBaseUrl
            .replace(/\/+$/, '')
            .replace(/^https:\/\//i, 'wss://')
            .replace(/^http:\/\//i, 'ws://')
        : null;

    const connectWs = (): void => {
      if (cancelled || wsBase === null || typeof WebSocket === 'undefined') {
        startFallbackPoll();
        return;
      }

      try {
        const socket = new WebSocket(`${wsBase}/v2/payments/${liveDigest}/ws`);
        ws = socket;

        socket.addEventListener('open', () => {
          if (cancelled) {
            socket.close();
            return;
          }
          const wasReconnect = reconnectAttempt > 0;
          wsConnected = true;
          reconnectAttempt = 0;
          stopFallbackPoll();
          clearPing();
          // 'ping' is answered at the Cloudflare edge via setWebSocketAutoResponse('ping','pong') ($0 DO wakeups!)
          pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send('ping');
            }
          }, 25_000);
          if (wasReconnect) {
            // Reconcile any event emitted during the brief disconnect
            void pollOnce();
          }
        });

        socket.addEventListener('message', (ev: MessageEvent<unknown>) => {
          if (cancelled) return;
          if (typeof ev.data !== 'string' || ev.data === 'pong') return;
          try {
            const payload = JSON.parse(ev.data) as { readonly payment?: Payment };
            if (payload.payment !== undefined) {
              setLivePayment(payload.payment);
            }
          } catch {
            // Ignore malformed realtime frame
          }
        });

        const scheduleReconnect = (): void => {
          wsConnected = false;
          clearPing();
          if (cancelled) return;
          startFallbackPoll();
          const expMs = Math.min(30_000, 1_000 * 2 ** Math.min(reconnectAttempt, 5));
          reconnectAttempt += 1;
          const jitterMs = Math.floor(expMs * (0.8 + Math.random() * 0.4));
          reconnectTimer = setTimeout(() => {
            connectWs();
          }, jitterMs);
        };

        socket.addEventListener('close', scheduleReconnect);
        socket.addEventListener('error', () => {
          try {
            socket.close();
          } catch {
            // Ignore close error
          }
        });
      } catch {
        startFallbackPoll();
      }
    };

    if (wsBase !== null && typeof WebSocket !== 'undefined') {
      connectWs();
    } else {
      startFallbackPoll();
    }

    return () => {
      cancelled = true;
      clearPing();
      stopFallbackPoll();
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
      }
      if (ws !== null) {
        try {
          ws.close();
        } catch {
          // Ignore close error
        }
      }
    };
  }, [liveDigest, apiBaseUrl, realtimeBaseUrl, terminalReached, pipelineOptions?.fetchFn]);

  // Hosted Solana ATA pre-funding helper on Exchange tab (`SWP-12`, `PAY-10`)
  const okRes: VerifiedPaymentPipelineResult | null = result?.ok === true ? result : null;

  useEffect(() => {
    if (okRes === null) return;
    const fam = okRes.decoded.familyName;
    if (
      (fam === 'eip155' && detectedEvmWallets.length > 0) ||
      (fam === 'solana' && detectedSolanaWallets.length > 0) ||
      (fam === 'sui' && detectedSuiWallets.length > 0)
    ) {
      setActiveTab('wallet');
    }
  }, [okRes, detectedEvmWallets.length, detectedSolanaWallets.length, detectedSuiWallets.length]);

  useEffect(() => {
    if (okRes === null || okRes.decoded.familyName !== 'solana') {
      setSolanaState({});
      return;
    }
    let cancelled = false;
    const isCancelled = (): boolean => cancelled;
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const rpcUrl = okRes.activeRpcUrl;
    const reader = pipelineOptions?.readerOverride as SolanaReader | undefined;

    if (okRes.decoded.terms.asset === undefined) {
      void (async () => {
        let rent0 = DEFAULT_SOLANA_EMPTY_RENT_LAMPORTS;
        if (rpcUrl !== undefined) {
          try {
            rent0 = await fetchSolanaMinimumRent(rpcUrl, 0, fetchFn);
          } catch {
            // Keep default rent estimate when RPC omits rent read
          }
        }
        let destEmpty = false;
        if (reader !== undefined && typeof reader.getBalance === 'function') {
          try {
            destEmpty = (await reader.getBalance(okRes.destinationFormatted)) === 0n;
          } catch {
            destEmpty = false;
          }
        }
        const nativeMinLamports = destEmpty ? computeFreshDestinationMinimum(rent0) : rent0;
        if (!isCancelled()) {
          setSolanaState({ nativeMinLamports, destinationEmpty: destEmpty });
        }
      })();
    } else {
      const depositAta =
        typeof okRes.deposit.extras['depositAta'] === 'string'
          ? okRes.deposit.extras['depositAta']
          : undefined;
      const tokenProgram =
        typeof okRes.deposit.extras['tokenProgram'] === 'string'
          ? okRes.deposit.extras['tokenProgram']
          : undefined;
      void (async () => {
        let ataExists = false;
        if (depositAta !== undefined) {
          if (reader !== undefined && typeof reader.getAccountInfo === 'function') {
            try {
              ataExists = (await reader.getAccountInfo(depositAta)) !== null;
            } catch {
              ataExists = false;
            }
          } else if (rpcUrl !== undefined) {
            try {
              ataExists = await fetchSolanaAccountExists(rpcUrl, depositAta, fetchFn);
            } catch {
              ataExists = false;
            }
          }
        }
        const isT22 = tokenProgram === TOKEN_2022_PROGRAM_ID;
        const ataSize = isT22 ? TOKEN_2022_MIN_ATA_SIZE : CLASSIC_SPL_ATA_SIZE;
        let ataRentLamports = isT22
          ? DEFAULT_SOLANA_T22_ATA_RENT_LAMPORTS
          : DEFAULT_SOLANA_CLASSIC_ATA_RENT_LAMPORTS;
        if (!ataExists && rpcUrl !== undefined) {
          try {
            ataRentLamports = await fetchSolanaMinimumRent(rpcUrl, ataSize, fetchFn);
          } catch {
            // Keep default ATA rent estimate when RPC omits rent read
          }
        }
        if (!isCancelled()) {
          setSolanaState({ ataExists, ataRentLamports });
        }
      })();
    }

    return () => {
      cancelled = true;
    };
  }, [okRes, pipelineOptions?.fetchFn, pipelineOptions?.readerOverride]);

  useEffect(() => {
    if (
      !isHosted() ||
      okRes === null ||
      okRes.decoded.familyName !== 'solana' ||
      apiBaseUrl === null ||
      apiBaseUrl.length === 0 ||
      typeof window === 'undefined'
    ) {
      setSolanaTxReqUri(null);
      return;
    }
    let cancelled = false;
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const origin = window.location.origin;
    const endpoint = `${origin}/api/solana/tx/${okRes.digestHex}`;
    void fetchFn(endpoint, { headers: { accept: 'application/json' } })
      .then((res) => {
        if (cancelled) return;
        if (res.ok) {
          setSolanaTxReqUri(`solana:${endpoint}`);
        } else {
          setSolanaTxReqUri(null);
        }
      })
      .catch(() => {
        if (!cancelled) setSolanaTxReqUri(null);
      });
    return () => {
      cancelled = true;
    };
  }, [okRes, apiBaseUrl, pipelineOptions?.fetchFn]);

  useEffect(() => {
    if (
      !isHosted() ||
      activeTab !== 'exchange' ||
      okRes === null ||
      okRes.decoded.familyName !== 'solana' ||
      okRes.decoded.terms.asset === undefined ||
      solanaState.ataExists !== false ||
      apiBaseUrl === null ||
      apiBaseUrl.length === 0
    ) {
      return;
    }
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    setPrefundStatus('requesting');
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const reader = pipelineOptions?.readerOverride as SolanaReader | undefined;
    const depositAta =
      typeof okRes.deposit.extras['depositAta'] === 'string'
        ? okRes.deposit.extras['depositAta']
        : undefined;
    const rpcUrl = okRes.activeRpcUrl;

    const recheckAta = async (): Promise<boolean> => {
      if (depositAta === undefined) return false;
      try {
        const exists =
          reader !== undefined && typeof reader.getAccountInfo === 'function'
            ? (await reader.getAccountInfo(depositAta)) !== null
            : rpcUrl !== undefined
              ? await fetchSolanaAccountExists(rpcUrl, depositAta, fetchFn)
              : false;
        if (exists && !cancelled) {
          setSolanaState((prev) => ({ ...prev, ataExists: true }));
          setPrefundStatus('ready');
          if (pollTimer !== undefined) {
            clearInterval(pollTimer);
            pollTimer = undefined;
          }
        }
        return exists;
      } catch {
        return false;
      }
    };

    const isCancelled = (): boolean => cancelled;
    void fetchFn(`${apiBaseUrl.replace(/\/$/, '')}/v2/payments/${okRes.digestHex}/prefund`, {
      method: 'POST',
    })
      .then(async (res) => {
        if (isCancelled()) return;
        if (!res.ok) {
          setPrefundStatus('unavailable');
          return;
        }
        const alreadyExists = await recheckAta();
        if (!alreadyExists && !isCancelled()) {
          pollTimer = setInterval(() => {
            void recheckAta();
          }, 3_000);
        }
      })
      .catch(() => {
        if (!isCancelled()) setPrefundStatus('unavailable');
      });
    return () => {
      cancelled = true;
      if (pollTimer !== undefined) {
        clearInterval(pollTimer);
      }
    };
  }, [activeTab, okRes, solanaState.ataExists, apiBaseUrl, pipelineOptions?.fetchFn, pipelineOptions?.readerOverride]);

  const formattedAmount = useMemo(() => {
    if (okRes === null || okRes.decoded.terms.amount === undefined) return null;
    return formatDisplayAmount(
      okRes.decoded.terms.amount,
      okRes.display.decimals,
      locale,
      Math.min(2, okRes.display.decimals),
    );
  }, [okRes, locale]);

  const resolvedStatus = useMemo((): string | null => {
    if (okRes === null) return null;
    const activePayment = livePayment ?? okRes.apiPayment;
    if (activePayment?.status !== undefined) return activePayment.status;
    const expected = okRes.decoded.terms.amount;
    if (expected === undefined) return 'arrivals';
    const onChain = okRes.balances.reduce((acc, b) => acc + b.amount, 0n);
    if (onChain >= expected && expected > 0n) return 'confirming';
    if (onChain > 0n) return 'partial';
    return 'waiting';
  }, [okRes, livePayment]);

  useEffect(() => {
    prevStatusRef.current = null;
  }, [idText]);

  useEffect(() => {
    if (resolvedStatus === null) return;
    if (prevStatusRef.current !== null && prevStatusRef.current !== resolvedStatus) {
      const entry = Object.hasOwn(strings.statuses, resolvedStatus)
        ? strings.statuses[resolvedStatus]
        : undefined;
      const msg =
        entry !== undefined
          ? `${entry.heading}. ${entry.happened}`
          : `${strings.unknownStatus.heading(resolvedStatus)}. ${strings.unknownStatus.happened}`;
      announce(msg);
    }
    prevStatusRef.current = resolvedStatus;
  }, [resolvedStatus, strings, announce]);

  if (result === null) {
    return (
      <section className="zk-card zk-stack">
        <h1>Checking payment link...</h1>
        <p className="zk-field__hint">Decoding payment terms and verifying contract anchor locally.</p>
      </section>
    );
  }

  // Blocking StopScreens (`PAY-02`): ZERO pay controls, ZERO address/QR shown
  if (!result.ok) {
    const { stop } = result;
    if (stop.kind === 'mixed_case') {
      return <StopScreen heading={strings.stops.mixedCase.heading} body={strings.stops.mixedCase.body} />;
    }
    if (stop.kind === 'damaged') {
      return <StopScreen heading={strings.stops.damaged.heading} body={strings.stops.damaged.body} />;
    }
    if (stop.kind === 'anchor_failed') {
      return <StopScreen heading={strings.stops.anchorFailed.heading} body={strings.stops.anchorFailed.body} />;
    }
    if (stop.kind === 'rpc_unreachable') {
      const symbol =
        stop.display.symbol ??
        (stop.decoded.terms.asset !== undefined ? 'base units (unknown decimals)' : 'native');
      const amtDisplay =
        stop.decoded.terms.amount !== undefined
          ? formatDisplayAmount(
              stop.decoded.terms.amount,
              stop.display.decimals,
              locale,
              Math.min(2, stop.display.decimals),
            ).display
          : null;
      return (
        <section className="zk-card zk-stack">
          <h1>
            {amtDisplay !== null
              ? `Pay ${amtDisplay} ${symbol} on ${stop.display.networkName}`
              : `Pay ${symbol} on ${stop.display.networkName}`}
          </h1>
          <div className="zk-row">
            <NetworkBadge networkName={stop.display.networkName} testnet={stop.display.testnet} />
            <AssetLine
              {...(stop.display.symbol !== undefined ? { registrySymbol: stop.display.symbol } : {})}
              networkName={stop.display.networkName}
              {...(stop.display.contractAddress !== undefined
                ? { contractAddress: stop.display.contractAddress }
                : {})}
            />
          </div>
          <Banner tone="warning" icon="alert" surface="trust">
            <div className="zk-stack">
              <strong>Can&apos;t reach the {stop.display.networkName} network right now.</strong>
              <span>
                This network requires a live contract check before the payment address can be shown.
                Switch to another network source or retry.
              </span>
              {onOpenRpcPicker !== undefined ? (
                <Button
                  variant="secondary"
                  onClick={() => {
                    onOpenRpcPicker(stop.display.caip2, stop.display.networkName);
                  }}
                >
                  Change network source
                </Button>
              ) : null}
            </div>
          </Banner>
        </section>
      );
    }
    if (stop.kind === 'mismatch') {
      const msg = strings.stops.addressMismatch(stop.source);
      return <StopScreen heading={msg.heading} body={msg.body} />;
    }
    if (stop.kind === 'unknown_term') {
      const recordHref = formatPayHref(`/x/${idText.trim()}`, undefined, isMirrorFragment);
      return (
        <StopScreen
          heading={strings.stops.unknownTerm.heading}
          body={strings.stops.unknownTerm.body}
          details={
            <Link
              href={recordHref}
              {...(onNavigate !== undefined
                ? {
                    onClick: () => {
                      onNavigate(recordHref);
                    },
                  }
                : {})}
            >
              Open read-only record
            </Link>
          }
        />
      );
    }
    const unsupportedRecordHref = formatPayHref(`/x/${idText.trim()}`, undefined, isMirrorFragment);
    return (
      <StopScreen
        heading={strings.stops.unsupported.heading}
        body={strings.stops.unsupported.body}
        details={
          <Link
            href={unsupportedRecordHref}
            {...(onNavigate !== undefined
              ? {
                  onClick: () => {
                    onNavigate(unsupportedRecordHref);
                  },
                }
              : {})}
          >
            Open read-only record
          </Link>
        }
      />
    );
  }

  const payment = livePayment ?? result.apiPayment;
  const isUnlistedToken =
    result.display.symbol === undefined && result.decoded.terms.asset !== undefined;
  const symbol =
    result.display.symbol ?? (isUnlistedToken ? 'base units (unknown decimals)' : 'native');
  const expectedAtomic = result.decoded.terms.amount;
  const onChainAtomic = result.balances.reduce((acc, b) => acc + b.amount, 0n);
  const quoteExpiryInfo =
    result.decoded.terms.quoteExpiry !== undefined
      ? formatQuoteExpirySafe(result.decoded.terms.quoteExpiry)
      : null;

  // Honest status: server persisted state when API reachable; on-chain balance truth when offline (`PAY-15`)
  const currentStatus =
    payment?.status ??
    (expectedAtomic === undefined
      ? 'arrivals'
      : onChainAtomic >= expectedAtomic && expectedAtomic > 0n
        ? 'confirming'
        : onChainAtomic > 0n
          ? 'partial'
          : 'waiting');

  const isSettled =
    payment?.settlement_status === 'forwarded' || payment?.settlement_status === 'settled';
  const isPaid =
    currentStatus === 'paid' ||
    currentStatus === 'paid_within_tolerance' ||
    currentStatus === 'paid_late';
  const isReusable = expectedAtomic === undefined || payment?.kind === 'reusable' || payment?.kind === 'per_customer';

  const explorerRecordHref = formatPayHref(`/x/${result.id}`, undefined, isMirrorFragment);
  const returnUrlCheck =
    payment?.redirect_url !== null && payment?.redirect_url !== undefined
      ? validateReturnUrl(payment.redirect_url, { allowLocalhost: import.meta.env.DEV })
      : null;

  const primaryWallet = detectedEvmWallets[0];
  const evmChainId =
    result.decoded.familyName === 'eip155'
      ? Number.parseInt(result.display.caip2.split(':')[1] ?? '0', 10)
      : 0;

  const solanaNativeEmpty =
    result.decoded.familyName === 'solana' &&
    result.decoded.terms.asset === undefined &&
    onChainAtomic === 0n;
  const solanaNativeMin = solanaState.nativeMinLamports ?? DEFAULT_SOLANA_EMPTY_RENT_LAMPORTS;
  const solanaBelowNativeMin =
    solanaNativeEmpty && expectedAtomic !== undefined && expectedAtomic < solanaNativeMin;
  const solanaTokenNeedsAta =
    result.decoded.familyName === 'solana' &&
    result.decoded.terms.asset !== undefined &&
    solanaState.ataExists === false;

  const handleWalletPay = async (wallet: DetectedEvmWallet): Promise<void> => {
    if (expectedAtomic === undefined || expectedAtomic <= 0n || evmChainId <= 0) return;
    setSending(true);
    setWalletError(null);
    try {
      const { address } = await connectEvmWallet(wallet.provider);
      const tokenAddress =
        result.display.contractAddress !== undefined
          ? (result.display.contractAddress as Address)
          : null;
      const hash = await sendEvmPayerTransfer(wallet.provider, {
        chainId: evmChainId,
        from: address,
        depositAddress: result.deposit.address as Address,
        amountAtomic: expectedAtomic,
        tokenAddress,
      });
      setTxHash(hash);
    } catch (err: unknown) {
      setWalletError(
        err instanceof Error
          ? err.message
          : "Didn't send? Try again or use another way to pay.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleSolanaWalletPay = async (wallet: SolanaWalletAdapter): Promise<void> => {
    if (expectedAtomic === undefined || expectedAtomic <= 0n || solanaBelowNativeMin) return;
    const rpcUrl = result.activeRpcUrl;
    if (rpcUrl === undefined) {
      setWalletError('No Solana RPC configured. Add an RPC source or copy the address.');
      return;
    }
    setSending(true);
    setWalletError(null);
    try {
      const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
      const referenceAddress = formatSolanaAddress(digest(result.decoded.payload));
      const chain = result.display.testnet ? 'solana:devnet' : 'solana:mainnet';
      let tokenCfg:
        | { readonly mint: string; readonly tokenProgramId: string; readonly decimals: number }
        | undefined;
      if (result.decoded.terms.asset !== undefined) {
        const mint =
          typeof result.deposit.extras['mint'] === 'string'
            ? result.deposit.extras['mint']
            : result.display.contractAddress;
        const tokenProgramId =
          typeof result.deposit.extras['tokenProgram'] === 'string'
            ? result.deposit.extras['tokenProgram']
            : undefined;
        if (mint === undefined) {
          throw new Error('Unable to resolve Solana token mint for transfer');
        }
        let decimals = result.display.decimals;
        let resolvedProgramId = tokenProgramId;
        if (result.display.registryAsset === undefined || resolvedProgramId === undefined) {
          const mintInfo = await fetchSolanaMintInfo(rpcUrl, mint, fetchFn);
          decimals = mintInfo.decimals;
          resolvedProgramId = mintInfo.tokenProgramId;
        }
        tokenCfg = { mint, tokenProgramId: resolvedProgramId, decimals };
      }
      const sig = await sendSolanaPayerTransfer({
        wallet,
        rpcUrl,
        chain,
        depositAddress: result.deposit.address,
        amountAtomic: expectedAtomic,
        referenceAddress,
        ...(tokenCfg !== undefined ? { token: tokenCfg } : {}),
        fetchFn,
      });
      setTxHash(sig);
    } catch (err: unknown) {
      setWalletError(
        err instanceof Error
          ? err.message
          : "Didn't send? Try again or use another way to pay.",
      );
    } finally {
      setSending(false);
    }
  };

  const handleSuiWalletPay = async (wallet: SuiWalletAdapter): Promise<void> => {
    if (expectedAtomic === undefined || expectedAtomic <= 0n) return;
    setSending(true);
    setWalletError(null);
    try {
      const coinType = result.display.contractAddress ?? SUI_NATIVE_COIN_TYPE;
      const txDigest = await sendSuiPayerTransfer({
        wallet,
        chain: result.display.caip2,
        depositAddress: result.deposit.address,
        amountAtomic: expectedAtomic,
        coinType,
      });
      setTxHash(txDigest);
    } catch (err: unknown) {
      setWalletError(
        err instanceof Error
          ? err.message
          : "Didn't send? Try again or use another way to pay.",
      );
    } finally {
      setSending(false);
    }
  };

  const qrCaption =
    formattedAmount !== null
      ? `Scan with your wallet. Send exactly ${formattedAmount.display} ${symbol} on ${result.display.networkName}.`
      : `Scan with your wallet to pay on ${result.display.networkName}.`;

  const addressBlockProps =
    result.crossCheck.kind === 'unchecked'
      ? {
          variant: 'unchecked' as const,
          uncheckedNote: result.crossCheck.reason,
        }
      : {
          variant: 'checked' as const,
          ...(result.crossCheck.kind === 'computed_here'
            ? {
                note: 'Computed on this device from the payment link. To double-check, open the link on another device and compare the marked group.',
              }
            : {}),
        };

  return (
    <div className="zk-stack">
      {/* 1. Compact Route & Recipient Header (`D-158`, `D-172`) */}
      <div className="zk-card zk-row" data-surface="trust">
        <span>
          <strong>{strings.routeHeaderPrefix}</strong> — Funds forward only to{' '}
          <bdi dir="ltr" translate="no" className="zk-mono">
            {shortAddr(result.destinationFormatted)}
          </bdi>
        </span>
        <Button
          variant="quiet"
          onClick={() => {
            setDetailsOpen(true);
          }}
        >
          {strings.paymentDetailsTitle}
        </Button>
      </div>

      {/* 2. Conditional WarningBanner slot — hidden on happy path (`D-160`, `D-172`) */}
      {result.risk.flagged ? (
        <WarningBanner
          kind="flagged_destination"
          destination={result.destinationFormatted}
          body={
            result.risk.reason ??
            'This recipient address has been flagged by public threat intelligence. Check with the recipient before sending.'
          }
        />
      ) : null}

      {payment?.destination_retired_at !== null && payment?.destination_retired_at !== undefined ? (
        <WarningBanner
          kind="address_retired"
          destination={result.destinationFormatted}
          body="The seller says this address is retired. Check with them before you send."
        />
      ) : null}

      {result.destinationCheck.status === 'refused' ? (
        <WarningBanner
          kind="destination_refused"
          destination={result.destinationFormatted}
          body={`Destination check flagged: ${result.destinationCheck.code}. Verify with the recipient before paying.`}
        />
      ) : null}

      {result.apiDegraded ? (
        <Banner tone="info" icon="info">
          Live status from zkpay is unavailable. Showing what the network reports.
        </Banner>
      ) : null}

      {result.rpcDegraded ? (
        <Banner tone="warning" icon="alert">
          <div className="zk-row">
            <span>Can&apos;t reach the {result.display.networkName} network right now.</span>
            {onOpenRpcPicker !== undefined ? (
              <Button
                variant="secondary"
                onClick={() => {
                  onOpenRpcPicker(result.display.caip2, result.display.networkName);
                }}
              >
                Change network source
              </Button>
            ) : null}
          </div>
        </Banner>
      ) : null}

      {/* 3. Main responsive 2-column checkout grid (1-col mobile, 2-col desktop >= 768px) */}
      <div className="zk-pay-grid">
        <div className="zk-card zk-stack">
          <h1>
            {formattedAmount !== null
              ? `Pay ${formattedAmount.display} ${symbol} on ${result.display.networkName}`
              : `Pay ${symbol} on ${result.display.networkName}`}
          </h1>
          <div className="zk-row">
            <NetworkBadge networkName={result.display.networkName} testnet={result.display.testnet} />
            <NetworkBand assetLabel={symbol} networkName={result.display.networkName} />
          </div>

          <AssetLine
            {...(result.display.symbol !== undefined ? { registrySymbol: result.display.symbol } : {})}
            networkName={result.display.networkName}
            {...(result.display.contractAddress !== undefined
              ? { contractAddress: result.display.contractAddress }
              : {})}
          />

          {formattedAmount !== null ? (
            <AmountBlock
              display={formattedAmount.display}
              copyValue={formattedAmount.copyValue}
              symbol={symbol}
              showCopyValueInline={formattedAmount.differsFromCopy}
            />
          ) : (
            <strong>Send any amount of {symbol}</strong>
          )}

          {quoteExpiryInfo !== null ? (
            <span className="zk-field__hint">
              {quoteExpiryInfo.expired
                ? `Advisory price hold ended (${quoteExpiryInfo.iso ?? `${quoteExpiryInfo.seconds}s`}). Confirm with the seller if needed — the payment address stays permanently valid.`
                : `Advisory price hold until ${quoteExpiryInfo.iso ?? `${quoteExpiryInfo.seconds}s`}.`}
            </span>
          ) : null}

          {/* Single prominent copyable address: the payment (deposit) address ONLY (`D-172`) */}
          <div data-pay-control="true">
            <AddressBlock
              address={result.deposit.address}
              networkName={result.display.networkName}
              caseSensitive={result.decoded.familyName === 'solana'}
              {...addressBlockProps}
            />
          </div>

          {solanaNativeEmpty ? (
            <Banner tone="info" icon="info">
              Send at least {formatSolLamportsCeil(solanaNativeMin)} SOL. A smaller SOL payment to
              this address is refused by the network, and your SOL stays with you.
              {solanaState.destinationEmpty === true
                ? ' The recipient account currently holds 0 SOL, so the first payment must clear its rent minimum.'
                : ''}
            </Banner>
          ) : null}

          {solanaTokenNeedsAta ? (
            <p className="zk-field__hint">
              Your wallet also pays about{' '}
              {formatSolLamportsCeil(
                solanaState.ataRentLamports ?? DEFAULT_SOLANA_CLASSIC_ATA_RENT_LAMPORTS,
                5,
              )}{' '}
              SOL to open this address&apos;s {symbol} account.
            </p>
          ) : null}

          {isReusable ? (
            <p className="zk-field__hint">
              Always copy this address from the seller&apos;s page, not from your wallet history.
            </p>
          ) : (
            <div className="zk-stack">
              <p className="zk-field__hint">
                Your wallet may warn that you&apos;ve never sent to this address. That&apos;s expected:
                every payment gets a fresh address.
              </p>
              <p className="zk-field__hint">
                If your wallet says this address looks similar to one you used before, stop. Copy it
                again from this page and check the marked group.
              </p>
            </div>
          )}

          {/* Status & Timeline */}
          {isPaid ? (
            <div className="zk-stack">
              <StateCard status={currentStatus} />
              {returnUrlCheck !== null && returnUrlCheck.ok ? (
                <Link href={returnUrlCheck.url}>
                  Return to {returnUrlCheck.domain.display}
                </Link>
              ) : null}
            </div>
          ) : isReusable && payment !== null && payment.transfers.length > 0 ? (
            <ArrivalsList
              heading={`Arrivals (${String(payment.transfers.length)})`}
              rows={payment.transfers.map((t, idx) => ({
                id: `${t.tx_hash}-${String(idx)}`,
                amountText: `${formatExactDecimal(BigInt(t.amount), result.display.decimals, 2)} ${symbol}`,
                ...(t.from !== null ? { sender: shortAddr(t.from) } : {}),
                timeText: t.block_time,
              }))}
            />
          ) : (
            <div className="zk-stack">
              <StatusTimeline steps={deriveStatusSteps(currentStatus, isSettled)} />
              {currentStatus !== 'waiting' && currentStatus !== 'seen' && currentStatus !== 'confirming' ? (
                <StateCard status={currentStatus} />
              ) : null}
            </div>
          )}

          {txHash !== null ? (
            <Banner tone="success" icon="check">
              Transfer sent:{' '}
              <bdi dir="ltr" translate="no" className="zk-mono">
                {shortAddr(txHash)}
              </bdi>
            </Banner>
          ) : null}
        </div>

        {/* Right column: Desktop 1-click detected wallet + QR + Exchange guide */}
        <div className="zk-card zk-stack" data-pay-control="true">
          <Tabs
            ariaLabel="Ways to pay"
            activeId={activeTab}
            onChange={(id) => {
              setActiveTab(id as 'wallet' | 'scan' | 'exchange');
            }}
            items={[
              {
                id: 'wallet',
                label: 'Wallet',
                content: (
                  <div className="zk-stack">
                    {result.decoded.familyName === 'eip155' && primaryWallet !== undefined ? (
                      <div className="zk-stack">
                        {detectedEvmWallets.map((w) => (
                          <Button
                            key={w.id}
                            variant="primary"
                            busy={sending}
                            disabled={expectedAtomic === undefined || isPaid}
                            onClick={() => {
                              void handleWalletPay(w);
                            }}
                          >
                            {formattedAmount !== null
                              ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                              : `Open ${w.name}`}
                          </Button>
                        ))}
                        <p className="zk-field__hint">
                          Plain transfer only — your wallet will never be asked for approvals or
                          off-chain signatures.
                        </p>
                      </div>
                    ) : result.decoded.familyName === 'solana' && detectedSolanaWallets.length > 0 ? (
                      <div className="zk-stack">
                        {solanaBelowNativeMin ? (
                          <Banner tone="warning" icon="alert">
                            This payment asks for less than the network&apos;s minimum for an empty
                            address.
                          </Banner>
                        ) : null}
                        {detectedSolanaWallets.map((w) => (
                          <Button
                            key={w.name}
                            variant="primary"
                            busy={sending}
                            disabled={expectedAtomic === undefined || isPaid || solanaBelowNativeMin}
                            onClick={() => {
                              void handleSolanaWalletPay(w);
                            }}
                          >
                            {formattedAmount !== null
                              ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                              : `Open ${w.name}`}
                          </Button>
                        ))}
                        <p className="zk-field__hint">
                          Plain transfer only — builds a direct transfer to this payment address
                          with the payment digest reference.
                        </p>
                      </div>
                    ) : result.decoded.familyName === 'sui' && detectedSuiWallets.length > 0 ? (
                      <div className="zk-stack">
                        {detectedSuiWallets.map((w) => (
                          <Button
                            key={w.name}
                            variant="primary"
                            busy={sending}
                            disabled={expectedAtomic === undefined || isPaid}
                            onClick={() => {
                              void handleSuiWalletPay(w);
                            }}
                          >
                            {formattedAmount !== null
                              ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                              : `Open ${w.name}`}
                          </Button>
                        ))}
                        <p className="zk-field__hint">
                          Plain coin transfer only — your wallet will never be asked for approvals
                          or off-chain signatures.
                        </p>
                      </div>
                    ) : (
                      <div className="zk-stack">
                        <p className="zk-field__hint">
                          No browser extension wallet detected for {result.display.networkName}. Scan
                          the QR code or copy the payment address.
                        </p>
                        <CopyButton
                          value={result.deposit.address}
                          label={strings.copyAddress(result.display.networkName)}
                          variant="primary"
                        />
                      </div>
                    )}
                    {walletError !== null ? (
                      <Banner tone="warning" icon="alert">
                        {walletError}
                      </Banner>
                    ) : null}
                  </div>
                ),
              },
              {
                id: 'scan',
                label: 'Scan',
                content: (
                  <PaymentQR
                    request={
                      result.decoded.familyName === 'solana' && solanaTxReqUri !== null
                        ? solanaTxReqUri
                        : result.paymentRequest.kind === 'uri'
                          ? result.paymentRequest.uri
                          : result.deposit.address
                    }
                    kind={
                      (result.decoded.familyName === 'solana' && solanaTxReqUri !== null) ||
                      result.paymentRequest.kind === 'uri'
                        ? 'uri'
                        : 'address'
                    }
                    fallbackAddress={result.deposit.address}
                    caption={
                      result.decoded.familyName === 'solana' && solanaTxReqUri !== null
                        ? `This QR asks ${typeof window !== 'undefined' ? window.location.host : 'pay.zkpay.cc'} to prepare the transaction. Your wallet will show where it sends; check it against the address on this page.`
                        : qrCaption
                    }
                    networkName={result.display.networkName}
                  />
                ),
              },
              {
                id: 'exchange',
                label: 'Exchange',
                content: (
                  <div className="zk-stack">
                    <div className="zk-row">
                      {EXCHANGES.map((ex) => (
                        <Button
                          key={ex}
                          variant={exchange === ex ? 'primary' : 'secondary'}
                          onClick={() => {
                            setExchange(ex);
                          }}
                        >
                          {ex}
                        </Button>
                      ))}
                    </div>

                    <p className="zk-field__hint">
                      {exchange} withdrawal route for {result.display.networkName} is not yet tested
                      by zkpay. Verify the network label carefully in {exchange} before withdrawing.
                    </p>

                    {result.decoded.familyName === 'solana' &&
                    result.decoded.terms.asset !== undefined &&
                    prefundStatus === 'requesting' ? (
                      <Banner tone="info" icon="info">
                        Getting this address ready for exchange payments. Wait for the ready tick
                        before withdrawing from an exchange.
                      </Banner>
                    ) : null}

                    {result.decoded.familyName === 'solana' &&
                    result.decoded.terms.asset !== undefined &&
                    prefundStatus === 'ready' ? (
                      <Banner tone="success" icon="check">
                        Ready for exchange payments — {symbol} token account confirmed on chain.
                      </Banner>
                    ) : null}

                    {result.decoded.familyName === 'solana' &&
                    result.decoded.terms.asset !== undefined &&
                    (prefundStatus === 'unavailable' ||
                      (solanaTokenNeedsAta && (!isHosted() || apiBaseUrl === null))) ? (
                      <Banner tone="warning" icon="alert">
                        This address isn&apos;t ready to receive {symbol} from exchanges yet. Pay
                        from a wallet (the Wallet tab creates it in the same step), or ask the
                        seller to activate it.
                      </Banner>
                    ) : null}

                    <ol className="zk-stack">
                      <li>Open Withdraw (or Send) in {exchange}. Choose {symbol}.</li>
                      <li>Choose the network <strong>{result.display.networkName}</strong>.</li>
                      <li>Paste the {result.display.networkName} payment address shown on the left.</li>
                      <li>
                        Enter the amount.{' '}
                        {formattedAmount !== null ? (
                          <strong>
                            {formattedAmount.display} {symbol} must arrive
                          </strong>
                        ) : (
                          'Ensure the net amount arrives'
                        )}{' '}
                        after your exchange&apos;s withdrawal fee.
                      </li>
                      <li>
                        If your exchange holds new addresses for 24 hours, that&apos;s fine — this
                        address stays active permanently.
                      </li>
                    </ol>

                    <Button
                      variant="secondary"
                      onClick={() => {
                        setProblemOpen(true);
                      }}
                    >
                      Already sent? Check transaction hash (TxID)
                    </Button>

                    {result.decoded.familyName === 'eip155' && result.decoded.terms.asset === undefined ? (
                      <p className="zk-field__hint">
                        A few services send native coin with too little gas. If yours fails, the
                        money stays with them.
                      </p>
                    ) : null}

                    {/* Factual Travel Rule card (`D-129`, `D-158`) */}
                    <div className="zk-card zk-stack">
                      <strong>If your exchange asks about this address</strong>
                      <span className="zk-field__hint">
                        Recipient address: <bdi dir="ltr" className="zk-mono">{shortAddr(result.destinationFormatted)}</bdi>{' '}
                        (see Payment details for full address)
                      </span>
                      <span className="zk-field__hint">
                        Address type: This payment address is an immutable smart contract that no
                        person or company controls. It can only forward funds to the recipient&apos;s
                        bound address.
                      </span>
                    </div>
                  </div>
                ),
              },
            ]}
          />
        </div>
      </div>

      {/* Calm 1-line footer */}
      <div className="zk-row zk-field__hint">
        <Button
          variant="quiet"
          onClick={() => {
            setDetailsOpen(true);
          }}
        >
          {strings.paymentDetailsTitle}
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            setProblemOpen(true);
          }}
        >
          Problem?
        </Button>
        <Link
          href={explorerRecordHref}
          {...(onNavigate !== undefined
            ? {
                onClick: () => {
                  onNavigate(explorerRecordHref);
                },
              }
            : {})}
        >
          Read-only record
        </Link>
        <span>Ref: {result.paymentRef}</span>
      </div>

      {result.decoded.familyName === 'eip155' ||
      result.decoded.familyName === 'solana' ||
      result.decoded.familyName === 'sui' ? (
        <ProblemSolverDialog
          open={problemOpen}
          onClose={() => {
            setProblemOpen(false);
          }}
          expected={{
            id: result.id,
            family: result.decoded.familyName,
            caip2: result.display.caip2,
            networkName: result.display.networkName,
            testnet: result.display.testnet,
            depositAddress: result.deposit.address,
            ...(typeof result.deposit.extras['depositAta'] === 'string'
              ? { depositAta: result.deposit.extras['depositAta'] }
              : {}),
            destinationAddress: result.destinationFormatted,
            ...(result.display.contractAddress !== undefined
              ? { expectedAssetContract: result.display.contractAddress }
              : {}),
            expectedSymbol: symbol,
          }}
          paymentRef={result.paymentRef}
          explorerRecordHref={explorerRecordHref}
          apiBaseUrl={apiBaseUrl}
          {...(pipelineOptions?.rpcOverrideUrls !== undefined
            ? { rpcOverrideUrls: pipelineOptions.rpcOverrideUrls }
            : {})}
          {...(pipelineOptions?.fetchFn !== undefined ? { fetchFn: pipelineOptions.fetchFn } : {})}
          {...(onNavigate !== undefined ? { onNavigate } : {})}
          {...(onOpenRpcPicker !== undefined
            ? {
                onOpenRpcPicker: () => {
                  onOpenRpcPicker(result.display.caip2, result.display.networkName);
                },
              }
            : {})}
        />
      ) : null}

      <PaymentDetailsDrawer
        open={detailsOpen}
        onClose={() => {
          setDetailsOpen(false);
        }}
        destination={result.destinationFormatted}
        destinationCaseSensitive={result.destinationCaseSensitive}
        networkName={result.display.networkName}
        id={result.id}
        paymentRef={result.paymentRef}
        {...(result.display.contractAddress !== undefined
          ? { contractAddress: result.display.contractAddress }
          : {})}
        destinationCheckNote={
          result.destinationCheck.status === 'accepted'
            ? 'Destination check passed on chain.'
            : result.destinationCheck.status === 'unchecked'
              ? 'Destination not checked (RPC unavailable).'
              : `Destination check flagged: ${result.destinationCheck.code}`
        }
        routeVerified={true}
        explorerHref={explorerRecordHref}
      />
    </div>
  );
}
