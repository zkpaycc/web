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
  Icon,
  Link,
  NetworkBadge,
  NetworkBand,
  PaymentDetailsDrawer,
  PaymentQR,
  StateCard,
  StatusTimeline,
  StopScreen,
  WarningBanner,
  useAnnounce,
  useUiStrings,
  type TimelineStep,
} from '@zkpay/ui';
import {
  CLASSIC_SPL_ATA_SIZE,
  TOKEN_2022_MIN_ATA_SIZE,
  connectEvmWallet,
  discoverSolanaWallets,
  discoverSuiWallets,
  fetchSolanaAccountExists,
  fetchSolanaMinimumRent,
  fetchSolanaMintInfo,
  getConnectedEvmWallet,
  sendEvmPayerTransfer,
  sendSolanaPayerTransfer,
  sendSuiPayerTransfer,
  subscribeEip6963Wallets,
  switchOrAddEvmChain,
  watchEvmWalletEvents,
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
import { buildEvmAddChainParams, formatQuoteExpirySafe } from '../rpc.ts';

const DEFAULT_SOLANA_EMPTY_RENT_LAMPORTS = 329_600n;
const DEFAULT_SOLANA_CLASSIC_ATA_RENT_LAMPORTS = 754_000n;
const DEFAULT_SOLANA_T22_ATA_RENT_LAMPORTS = 770_000n;

function formatSolLamportsCeil(lamports: bigint, decimals = 7): string {
  const factor = 10n ** BigInt(9 - decimals);
  const rounded = (lamports + factor - 1n) / factor;
  return formatExactDecimal(rounded * factor, 9, Math.min(5, decimals));
}

export interface CheckoutScreenProps {
  readonly idText: string;
  readonly locale: SupportedLocale;
  readonly isMirrorFragment: boolean;
  readonly apiBaseUrl: string | null;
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

interface EvmWalletConnection {
  readonly walletId: string;
  readonly walletName: string;
  readonly address: Address;
  readonly chainId: number;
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
  const [mobileQrOpen, setMobileQrOpen] = useState(false);
  const [solanaTxReqUri, setSolanaTxReqUri] = useState<string | null>(null);
  const [detectedEvmWallets, setDetectedEvmWallets] = useState<readonly DetectedEvmWallet[]>([]);
  const [detectedSolanaWallets, setDetectedSolanaWallets] = useState<readonly SolanaWalletAdapter[]>([]);
  const [detectedSuiWallets, setDetectedSuiWallets] = useState<readonly SuiWalletAdapter[]>([]);
  const [evmConn, setEvmConn] = useState<EvmWalletConnection | null>(null);
  const [walletNotice, setWalletNotice] = useState<string | null>(null);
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
    const unsub = subscribeEip6963Wallets((wallets) => {
      setDetectedEvmWallets(wallets);
    });
    setDetectedSolanaWallets(discoverSolanaWallets());
    setDetectedSuiWallets(discoverSuiWallets());
    return unsub;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const probe = async (): Promise<void> => {
      for (const wallet of detectedEvmWallets) {
        const connected = await getConnectedEvmWallet(wallet.provider);
        if (cancelled) return;
        if (connected !== null) {
          setEvmConn({
            walletId: wallet.id,
            walletName: wallet.name,
            address: connected.address,
            chainId: connected.chainId,
          });
          return;
        }
      }
    };
    if (detectedEvmWallets.length > 0 && evmConn === null) {
      void probe();
    }
    return () => {
      cancelled = true;
    };
  }, [detectedEvmWallets, evmConn]);

  useEffect(() => {
    if (evmConn === null) return;
    const activeWallet = detectedEvmWallets.find((w) => w.id === evmConn.walletId);
    if (activeWallet === undefined) return;
    return watchEvmWalletEvents(activeWallet.provider, {
      onAccountsChanged: (accounts) => {
        const next = accounts[0];
        if (next === undefined) {
          setEvmConn(null);
          return;
        }
        setEvmConn((prev) =>
          prev !== null ? { ...prev, address: next as Address } : null,
        );
      },
      onChainChanged: (nextChainId) => {
        setEvmConn((prev) => (prev !== null ? { ...prev, chainId: nextChainId } : null));
        setWalletNotice(null);
      },
      onDisconnect: () => {
        setEvmConn(null);
      },
    });
  }, [evmConn?.walletId, detectedEvmWallets]);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setLivePayment(null);
    setTxHash(null);
    setWalletError(null);
    setWalletNotice(null);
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

  const liveId = result?.ok === true ? result.id : null;
  const terminalReached =
    livePayment !== null &&
    (livePayment.status === 'paid' ||
      livePayment.status === 'paid_within_tolerance' ||
      livePayment.status === 'paid_late') &&
    (livePayment.settlement_status === 'forwarded' || livePayment.settlement_status === 'settled');

  useEffect(() => {
    if (liveId === null || apiBaseUrl === null || apiBaseUrl.length === 0 || terminalReached) {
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
        const resp = await fetchFn(`${apiClean}/v2/payments/${encodeURIComponent(liveId)}`, { headers });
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
        // Silent retry on next interval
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
        const socket = new WebSocket(`${wsBase}/v2/payments/${encodeURIComponent(liveId)}/ws`);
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
          pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send('ping');
            }
          }, 25_000);
          if (wasReconnect) {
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
  }, [liveId, apiBaseUrl, realtimeBaseUrl, terminalReached, pipelineOptions?.fetchFn]);

  const okRes: VerifiedPaymentPipelineResult | null = result?.ok === true ? result : null;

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
            // Keep default ATA rent estimate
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
    const endpoint = `${origin}/api/solana/tx/${encodeURIComponent(okRes.id)}`;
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

  const requestSolanaPrefund = async (): Promise<void> => {
    if (
      !isHosted() ||
      okRes === null ||
      okRes.decoded.familyName !== 'solana' ||
      okRes.decoded.terms.asset === undefined ||
      apiBaseUrl === null ||
      apiBaseUrl.length === 0
    ) {
      return;
    }
    setPrefundStatus('requesting');
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const reader = pipelineOptions?.readerOverride as SolanaReader | undefined;
    const depositAta =
      typeof okRes.deposit.extras['depositAta'] === 'string'
        ? okRes.deposit.extras['depositAta']
        : undefined;
    const rpcUrl = okRes.activeRpcUrl;

    try {
      const res = await fetchFn(
        `${apiBaseUrl.replace(/\/$/, '')}/v2/payments/${encodeURIComponent(okRes.id)}/prefund`,
        { method: 'POST' },
      );
      if (!res.ok) {
        setPrefundStatus('unavailable');
        return;
      }
      for (let attempt = 0; attempt < 10; attempt += 1) {
        if (depositAta !== undefined) {
          const exists =
            reader !== undefined && typeof reader.getAccountInfo === 'function'
              ? (await reader.getAccountInfo(depositAta)) !== null
              : rpcUrl !== undefined
                ? await fetchSolanaAccountExists(rpcUrl, depositAta, fetchFn)
                : false;
          if (exists) {
            setSolanaState((prev) => ({ ...prev, ataExists: true }));
            setPrefundStatus('ready');
            return;
          }
        }
        await new Promise((r) => setTimeout(r, 2_000));
      }
      setPrefundStatus('unavailable');
    } catch {
      setPrefundStatus('unavailable');
    }
  };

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
      <section className="zk-skeleton-card zk-stack">
        <h1>Checking payment link...</h1>
        <p className="zk-field__hint">
          Decoding payment terms and verifying the immutable contract anchor locally.
        </p>
      </section>
    );
  }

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
        <section className="zk-card zk-card--elevated zk-stack">
          <div className="zk-checkout-meta-row">
            <NetworkBadge networkName={stop.display.networkName} testnet={stop.display.testnet} />
          </div>
          <h1>
            {amtDisplay !== null
              ? `Pay ${amtDisplay} ${symbol} on ${stop.display.networkName}`
              : `Pay ${symbol} on ${stop.display.networkName}`}
          </h1>
          <AssetLine
            {...(stop.display.symbol !== undefined ? { registrySymbol: stop.display.symbol } : {})}
            networkName={stop.display.networkName}
            {...(stop.display.contractAddress !== undefined
              ? { contractAddress: stop.display.contractAddress }
              : {})}
          />
          <Banner tone="warning" icon="alert" surface="trust">
            <div className="zk-stack zk-stack--sm">
              <strong>Can&apos;t reach the {stop.display.networkName} network right now.</strong>
              <span>
                This network requires a live contract check before the payment address can be shown.
                Switch to another network source or retry.
              </span>
              {onOpenRpcPicker !== undefined ? (
                <div>
                  <Button
                    variant="secondary"
                    onClick={() => {
                      onOpenRpcPicker(stop.display.caip2, stop.display.networkName);
                    }}
                  >
                    Change network source
                  </Button>
                </div>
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
  const isReusable =
    expectedAtomic === undefined ||
    payment?.kind === 'reusable' ||
    payment?.kind === 'per_customer';

  const explorerRecordHref = formatPayHref(`/x/${result.id}`, undefined, isMirrorFragment);
  const returnUrlCheck =
    payment?.redirect_url !== null && payment?.redirect_url !== undefined
      ? validateReturnUrl(payment.redirect_url, { allowLocalhost: import.meta.env.DEV })
      : null;

  const evmChainId =
    result.decoded.familyName === 'eip155'
      ? Number.parseInt(result.display.caip2.split(':')[1] ?? '0', 10)
      : 0;
  const evmAddChainParams =
    result.decoded.familyName === 'eip155'
      ? buildEvmAddChainParams(result.display.caip2, pipelineOptions?.rpcOverrideUrls)
      : undefined;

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

  const handleEvmWalletAction = async (wallet: DetectedEvmWallet): Promise<void> => {
    if (expectedAtomic === undefined || expectedAtomic <= 0n || evmChainId <= 0) return;
    setSending(true);
    setWalletError(null);
    setWalletNotice(null);
    try {
      const connected = await connectEvmWallet(wallet.provider);
      setEvmConn({
        walletId: wallet.id,
        walletName: wallet.name,
        address: connected.address,
        chainId: connected.chainId,
      });

      if (connected.chainId !== evmChainId) {
        await switchOrAddEvmChain(wallet.provider, evmChainId, evmAddChainParams);
        setEvmConn({
          walletId: wallet.id,
          walletName: wallet.name,
          address: connected.address,
          chainId: evmChainId,
        });
        setWalletNotice(
          `Switched ${wallet.name} to ${result.display.networkName}. Click Pay again to confirm your transfer.`,
        );
        return;
      }

      const tokenAddress =
        result.display.contractAddress !== undefined
          ? (result.display.contractAddress as Address)
          : null;
      const hash = await sendEvmPayerTransfer(
        wallet.provider,
        {
          chainId: evmChainId,
          from: connected.address,
          depositAddress: result.deposit.address as Address,
          amountAtomic: expectedAtomic,
          tokenAddress,
        },
        evmAddChainParams,
      );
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
      ? `Scan with your wallet · ${formattedAmount.display} ${symbol} on ${result.display.networkName}`
      : `Scan with your wallet · ${result.display.networkName}`;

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

  const hasDetectedWallet =
    (result.decoded.familyName === 'eip155' && detectedEvmWallets.length > 0) ||
    (result.decoded.familyName === 'solana' && detectedSolanaWallets.length > 0) ||
    (result.decoded.familyName === 'sui' && detectedSuiWallets.length > 0);

  const headlineText =
    formattedAmount !== null
      ? `Pay ${formattedAmount.display} ${symbol} on ${result.display.networkName}`
      : `Pay ${symbol} on ${result.display.networkName}`;

  return (
    <div className="zk-checkout-shell">
      <div className="zk-trust-bar" data-surface="trust">
        <span className="zk-trust-bar__lead">
          <Icon name="shield-check" className="zk-icon--sm zk-icon--verified" />
          <strong>{strings.routeHeaderPrefix}</strong>
          <span aria-hidden="true">·</span>
          <span>
            Forwards only to{' '}
            <bdi dir="ltr" translate="no" className="zk-mono">
              {shortAddr(result.destinationFormatted)}
            </bdi>
          </span>
        </span>
        <Button
          variant="quiet"
          className="zk-trust-bar__action"
          onClick={() => {
            setDetailsOpen(true);
          }}
        >
          <span>{strings.paymentDetailsTitle}</span>
          <Icon name="chevron-end" className="zk-icon--xs" />
        </Button>
      </div>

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
          <div className="zk-row zk-row--between">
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

      <div className="zk-checkout-card">
        <section className="zk-checkout-pane" aria-label="Payment details and address">
          <div className="zk-checkout-hero">
            <div className="zk-checkout-meta-row">
              <NetworkBadge
                networkName={result.display.networkName}
                testnet={result.display.testnet}
              />
              <NetworkBand assetLabel={symbol} networkName={result.display.networkName} />
            </div>

            <h1 className="zk-field__hint">{headlineText}</h1>

            {isUnlistedToken ? (
              <AssetLine
                networkName={result.display.networkName}
                {...(result.display.contractAddress !== undefined
                  ? { contractAddress: result.display.contractAddress }
                  : {})}
              />
            ) : null}

            {formattedAmount !== null ? (
              <AmountBlock
                size="hero"
                display={formattedAmount.display}
                copyValue={formattedAmount.copyValue}
                symbol={symbol}
                showCopyValueInline={formattedAmount.differsFromCopy}
              />
            ) : (
              <strong className="zk-amount__value">Send any amount of {symbol}</strong>
            )}

            {quoteExpiryInfo !== null ? (
              <span className="zk-field__hint">
                {quoteExpiryInfo.expired
                  ? `Advisory price hold ended (${quoteExpiryInfo.iso ?? `${quoteExpiryInfo.seconds}s`}). Confirm with the seller if needed — the payment address stays permanently valid.`
                  : `Advisory price hold until ${quoteExpiryInfo.iso ?? `${quoteExpiryInfo.seconds}s`}.`}
              </span>
            ) : null}
          </div>

          <div data-pay-control="true" className="zk-stack zk-stack--sm">
            <AddressBlock
              address={result.deposit.address}
              networkName={result.display.networkName}
              caseSensitive={result.decoded.familyName === 'solana'}
              {...addressBlockProps}
            />

            {solanaNativeEmpty ? (
              <Banner tone="info" icon="info">
                Send at least {formatSolLamportsCeil(solanaNativeMin)} SOL. A smaller SOL payment to
                this address is refused by the network, and your SOL stays with you.
                {solanaState.destinationEmpty === true
                  ? ' The recipient account currently holds 0 SOL, so the first payment must clear its rent minimum.'
                  : ''}
              </Banner>
            ) : null}

            {solanaTokenNeedsAta || prefundStatus === 'ready' ? (
              <div className="zk-stack zk-stack--xs">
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
                {solanaTokenNeedsAta && isHosted() && apiBaseUrl !== null && prefundStatus === 'idle' ? (
                  <div>
                    <Button
                      variant="quiet"
                      className="zk-checkout-footer__btn"
                      onClick={() => {
                        void requestSolanaPrefund();
                      }}
                    >
                      Paying from an exchange? Activate {symbol} account first
                    </Button>
                  </div>
                ) : null}
                {prefundStatus === 'requesting' ? (
                  <Banner tone="info" icon="info">
                    Activating {symbol} token account for exchange withdrawals...
                  </Banner>
                ) : prefundStatus === 'ready' ? (
                  <Banner tone="success" icon="check">
                    Ready for exchange withdrawals — {symbol} account active on chain.
                  </Banner>
                ) : prefundStatus === 'unavailable' ? (
                  <Banner tone="warning" icon="alert">
                    Pay from a Solana wallet (it creates the token account automatically), or ask
                    the seller to activate it.
                  </Banner>
                ) : null}
              </div>
            ) : null}

            <div className="zk-safety-note">
              {isReusable ? (
                <span>
                  Always copy this address from the seller&apos;s page, not from your wallet
                  history.
                </span>
              ) : (
                <>
                  <span>
                    Every payment gets a fresh address — a first-time send notice in your wallet is
                    normal.
                  </span>
                  <span>
                    If your wallet says this address looks similar to one you used before, stop.
                    Copy it again from this page and check the marked group.
                  </span>
                </>
              )}
            </div>
          </div>

          {txHash !== null ? (
            <Banner tone="success" icon="check">
              Transfer sent:{' '}
              <bdi dir="ltr" translate="no" className="zk-mono">
                {shortAddr(txHash)}
              </bdi>
            </Banner>
          ) : null}

          {isPaid ? (
            <div className="zk-stack zk-stack--sm">
              <StateCard status={currentStatus} />
              {returnUrlCheck !== null && returnUrlCheck.ok ? (
                <div>
                  <Link href={returnUrlCheck.url}>
                    Return to {returnUrlCheck.domain.display}
                  </Link>
                </div>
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
            <div className="zk-stack zk-stack--sm">
              <span className="zk-section-label">Payment status</span>
              <StatusTimeline steps={deriveStatusSteps(currentStatus, isSettled)} />
              {currentStatus !== 'waiting' &&
              currentStatus !== 'seen' &&
              currentStatus !== 'confirming' ? (
                <StateCard status={currentStatus} />
              ) : null}
            </div>
          )}
        </section>

        <aside
          className="zk-checkout-pane zk-checkout-pane--rail"
          data-pay-control="true"
          aria-label="Pay with wallet or QR code"
        >
          <div className="zk-stack">
            {hasDetectedWallet ? (
              <div className="zk-stack zk-stack--sm">
                <span className="zk-section-label">Pay with wallet</span>

                {result.decoded.familyName === 'eip155' && evmConn !== null ? (
                  <div className="zk-wallet-status">
                    <span className="zk-row">
                      <span
                        className={
                          evmConn.chainId === evmChainId
                            ? 'zk-wallet-status__dot'
                            : 'zk-wallet-status__dot zk-wallet-status__dot--warn'
                        }
                      />
                      <strong>{evmConn.walletName}</strong>
                      <bdi dir="ltr" translate="no" className="zk-mono">
                        {shortAddr(evmConn.address)}
                      </bdi>
                    </span>
                    <span className="zk-field__hint">
                      {evmConn.chainId === evmChainId
                        ? result.display.networkName
                        : `Chain ${String(evmConn.chainId)}`}
                    </span>
                  </div>
                ) : null}

                {result.decoded.familyName === 'eip155' ? (
                  <div className="zk-stack zk-stack--xs zk-mobile-sticky-cta">
                    {detectedEvmWallets.map((w) => {
                      const isThisConn = evmConn?.walletId === w.id;
                      const wrongChain = isThisConn && evmConn.chainId !== evmChainId;
                      const btnLabel = wrongChain
                        ? `Switch ${w.name} to ${result.display.networkName}`
                        : formattedAmount !== null
                          ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                          : `Open ${w.name}`;
                      return (
                        <Button
                          key={w.id}
                          variant="primary"
                          fullWidth
                          busy={sending}
                          disabled={expectedAtomic === undefined || isPaid}
                          onClick={() => {
                            void handleEvmWalletAction(w);
                          }}
                        >
                          {w.icon !== undefined ? (
                            <img src={w.icon} alt="" className="zk-wallet-icon" />
                          ) : (
                            <Icon name="wallet" className="zk-icon--sm" />
                          )}
                          <span>{btnLabel}</span>
                        </Button>
                      );
                    })}
                  </div>
                ) : result.decoded.familyName === 'solana' ? (
                  <div className="zk-stack zk-stack--xs zk-mobile-sticky-cta">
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
                        fullWidth
                        busy={sending}
                        disabled={expectedAtomic === undefined || isPaid || solanaBelowNativeMin}
                        onClick={() => {
                          void handleSolanaWalletPay(w);
                        }}
                      >
                        {w.icon !== undefined ? (
                          <img src={w.icon} alt="" className="zk-wallet-icon" />
                        ) : (
                          <Icon name="wallet" className="zk-icon--sm" />
                        )}
                        <span>
                          {formattedAmount !== null
                            ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                            : `Open ${w.name}`}
                        </span>
                      </Button>
                    ))}
                  </div>
                ) : (
                  <div className="zk-stack zk-stack--xs zk-mobile-sticky-cta">
                    {detectedSuiWallets.map((w) => (
                      <Button
                        key={w.name}
                        variant="primary"
                        fullWidth
                        busy={sending}
                        disabled={expectedAtomic === undefined || isPaid}
                        onClick={() => {
                          void handleSuiWalletPay(w);
                        }}
                      >
                        {w.icon !== undefined ? (
                          <img src={w.icon} alt="" className="zk-wallet-icon" />
                        ) : (
                          <Icon name="wallet" className="zk-icon--sm" />
                        )}
                        <span>
                          {formattedAmount !== null
                            ? `Pay ${formattedAmount.display} ${symbol} with ${w.name}`
                            : `Open ${w.name}`}
                        </span>
                      </Button>
                    ))}
                  </div>
                )}

                {walletNotice !== null ? (
                  <Banner tone="info" icon="check">
                    {walletNotice}
                  </Banner>
                ) : null}

                {walletError !== null ? (
                  <Banner tone="warning" icon="alert">
                    {walletError}
                  </Banner>
                ) : null}

                <p className="zk-field__hint">
                  Plain transfer only — never requests approvals or off-chain signatures.
                </p>

                <div className="zk-divider">
                  <span>or scan with mobile wallet</span>
                </div>
              </div>
            ) : (
              <div className="zk-stack zk-stack--xs">
                <span className="zk-section-label">Scan with wallet</span>
              </div>
            )}

            <div className="zk-qr-mobile-toggle">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  setMobileQrOpen((v) => !v);
                }}
              >
                <Icon name="qr" className="zk-icon--sm" />
                <span>{mobileQrOpen ? 'Hide QR code' : 'Show QR code for another device'}</span>
              </Button>
            </div>

            <div
              className={[
                'zk-qr-desktop-wrap',
                !mobileQrOpen ? 'zk-qr-desktop-wrap--hidden-mobile' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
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
                    ? `This QR asks ${typeof window !== 'undefined' ? window.location.host : 'pay.zkpay.cc'} to prepare the transaction. Check the address in your wallet against this page.`
                    : qrCaption
                }
                networkName={result.display.networkName}
              />
            </div>

            {!hasDetectedWallet ? (
              <CopyButton
                value={result.deposit.address}
                label={strings.copyAddress(result.display.networkName)}
                variant="secondary"
              />
            ) : null}
          </div>
        </aside>
      </div>

      <footer className="zk-checkout-footer">
        <div className="zk-checkout-footer__links">
          <Button
            variant="quiet"
            className="zk-checkout-footer__btn"
            onClick={() => {
              setProblemOpen(true);
            }}
          >
            <Icon name="help" className="zk-icon--xs" />
            <span>Problem?</span>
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
        </div>
        <span className="zk-mono">Ref {result.paymentRef}</span>
      </footer>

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
