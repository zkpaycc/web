import {
  createUiStrings,
  localeDirection,
  resolveLocale,
  type SupportedLocale,
} from '@zkpay/i18n';
import {
  Banner,
  Button,
  Dialog,
  RpcPicker,
  SkipLink,
  UiProvider,
} from '@zkpay/ui';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { isHosted } from './buildMode.ts';
import type { PipelineOptions } from './pipeline.ts';
import { formatPayHref, parsePayLocation } from './router.ts';
import { getRpcUrlsForNetwork, saveCustomRpcUrl } from './rpc.ts';
import { CheckoutScreen } from './screens/CheckoutScreen.tsx';
import { CreateScreen } from './screens/CreateScreen.tsx';
import { ExplorerHomeScreen, ExplorerRecordScreen } from './screens/ExplorerScreen.tsx';
import { OrderScreen } from './screens/OrderScreen.tsx';

const LOCALE_STORAGE_KEY = 'zkpay.locale';

function readSavedLocale(): string | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

function saveSelectedLocale(locale: SupportedLocale): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export interface PayAppProps {
  /** Initial pathname override (for SSR/tests). Defaults to `window.location.pathname`. */
  readonly initialPathname?: string;
  /** Initial hash override (for tests). Defaults to `window.location.hash`. */
  readonly initialHash?: string;
  /** Hosted API base URL, or `null` for strict offline mirror mode (`TEST-04`). */
  readonly apiBaseUrl?: string | null;
  /** Optional Cloudflare Workers Durable Object WebSocket base URL (`wss://realtime.zkpay.cc`). */
  readonly realtimeBaseUrl?: string | null;
  /** Optional pipeline overrides (for deterministic unit/E2E tests). */
  readonly pipelineOptions?: PipelineOptions;
}

const DEFAULT_API_URL: string | null =
  isHosted() && typeof import.meta.env['VITE_API_URL'] === 'string'
    ? import.meta.env['VITE_API_URL']
    : null;

const DEFAULT_REALTIME_URL: string | null =
  isHosted() && typeof import.meta.env['VITE_REALTIME_URL'] === 'string'
    ? import.meta.env['VITE_REALTIME_URL']
    : null;

export function PayApp({
  initialPathname,
  initialHash,
  apiBaseUrl = DEFAULT_API_URL,
  realtimeBaseUrl = DEFAULT_REALTIME_URL,
  pipelineOptions,
}: PayAppProps): ReactElement {
  const [loc, setLoc] = useState<{ readonly pathname: string; readonly hash: string }>(() => ({
    pathname: initialPathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/'),
    hash: initialHash ?? (typeof window !== 'undefined' ? window.location.hash : ''),
  }));
  const [locale, setLocale] = useState<SupportedLocale>(() =>
    resolveLocale({
      saved: readSavedLocale(),
      browserLocales: typeof navigator !== 'undefined' ? [...navigator.languages] : ['en'],
    }),
  );
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>('system');
  const [rpcModal, setRpcModal] = useState<{ readonly caip2: string; readonly name: string } | null>(
    null,
  );
  const [rpcOverrideMap, setRpcOverrideMap] = useState<Readonly<Record<string, string>>>({});
  const [shortLinkError, setShortLinkError] = useState<string | null>(null);

  const parsed = useMemo(() => parsePayLocation(loc.pathname, loc.hash), [loc.pathname, loc.hash]);
  const isMirrorRouting = !isHosted() || parsed.isMirrorFragment;
  const strings = useMemo(() => createUiStrings(locale), [locale]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
      document.documentElement.dir = localeDirection(locale);
      if (theme === 'system') {
        document.documentElement.removeAttribute('data-theme');
      } else {
        document.documentElement.setAttribute('data-theme', theme);
      }
    }
  }, [locale, theme]);

  // Canonicalize uppercase `/P/<ID>` and `#forward` URLs via `history.replaceState` (`PAY-01`, `EXP-02`)
  useEffect(() => {
    if (parsed.canonicalHref !== undefined && typeof window !== 'undefined') {
      window.history.replaceState(null, '', parsed.canonicalHref);
    }
  }, [parsed.canonicalHref]);

  const navigate = useCallback((href: string) => {
    setShortLinkError(null);
    if (typeof window !== 'undefined' && initialPathname === undefined) {
      window.history.pushState(null, '', href);
      setLoc({ pathname: window.location.pathname, hash: window.location.hash });
      return;
    }
    const hashIdx = href.indexOf('#');
    if (hashIdx >= 0) {
      setLoc({ pathname: href.slice(0, hashIdx) || '/', hash: href.slice(hashIdx) });
    } else {
      setLoc({ pathname: href, hash: '' });
    }
  }, [initialPathname]);

  useEffect(() => {
    if (typeof window === 'undefined' || initialPathname !== undefined) return;
    const onPop = (): void => {
      setLoc({ pathname: window.location.pathname, hash: window.location.hash });
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('hashchange', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('hashchange', onPop);
    };
  }, [initialPathname]);

  // Resolve short links (`/r/<digest>`, `/o/<handle>`) once via hosted API then rewrite to canonical local-first URL (`PAY-01`)
  const routeKind = parsed.route.kind;
  const routeKey =
    parsed.route.kind === 'short_payment'
      ? parsed.route.digest
      : parsed.route.kind === 'short_order'
        ? parsed.route.handle
        : '';

  useEffect(() => {
    if (routeKind !== 'short_payment' && routeKind !== 'short_order') return;
    if (apiBaseUrl === null || apiBaseUrl.length === 0) {
      setShortLinkError('Short links require zkpay API. Use the full /p/<id> or /o#<ids> link offline.');
      return;
    }
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const base = apiBaseUrl.replace(/\/$/, '');
    let cancelled = false;

    if (routeKind === 'short_payment') {
      void fetchFn(`${base}/v2/payments/${encodeURIComponent(routeKey)}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
          const body = (await res.json()) as { id?: string };
          if (!cancelled && typeof body.id === 'string') {
            navigate(formatPayHref(`/p/${body.id}`, undefined, parsed.isMirrorFragment));
          }
        })
        .catch(() => {
          if (!cancelled) setShortLinkError('Unable to resolve short payment link.');
        });
    } else {
      void fetchFn(`${base}/v2/orders/${encodeURIComponent(routeKey)}`)
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${String(res.status)}`);
          const body = (await res.json()) as { payments?: Array<{ id?: string }> };
          const ids = (body.payments ?? [])
            .map((p) => p.id)
            .filter((x): x is string => typeof x === 'string');
          if (!cancelled && ids.length > 0) {
            navigate(
              parsed.isMirrorFragment
                ? `/#/o/${ids.join(',')}`
                : `/o#${ids.join(',')}`,
            );
          }
        })
        .catch(() => {
          if (!cancelled) setShortLinkError('Unable to resolve short order link.');
        });
    }

    return () => {
      cancelled = true;
    };
  }, [routeKind, routeKey, apiBaseUrl, navigate, parsed.isMirrorFragment, pipelineOptions?.fetchFn]);

  const mergedPipelineOptions = useMemo((): PipelineOptions => {
    const selectedCustom = Object.values(rpcOverrideMap);
    return {
      ...pipelineOptions,
      ...(selectedCustom.length > 0 && pipelineOptions?.rpcOverrideUrls === undefined
        ? { rpcOverrideUrls: selectedCustom }
        : {}),
    };
  }, [pipelineOptions, rpcOverrideMap]);

  const { route } = parsed;

  return (
    <UiProvider strings={strings}>
      <SkipLink />
      <header className="zk-container zk-row">
        <strong>zkpay</strong>
        <nav className="zk-row" aria-label="Main navigation">
          <Button
            variant={route.kind === 'home' || route.kind === 'explorer_home' ? 'primary' : 'quiet'}
            onClick={() => {
              navigate(formatPayHref('/x', undefined, isMirrorRouting));
            }}
          >
            Explorer
          </Button>
          <Button
            variant={route.kind === 'create' ? 'primary' : 'quiet'}
            onClick={() => {
              navigate(formatPayHref('/new', undefined, isMirrorRouting));
            }}
          >
            Create link
          </Button>
        </nav>

        <div className="zk-row">
          <Button
            variant="quiet"
            onClick={() => {
              setLocale((l) => {
                const next: SupportedLocale = l === 'en' ? 'ar' : 'en';
                saveSelectedLocale(next);
                return next;
              });
            }}
          >
            {locale === 'en' ? 'العربية (RTL)' : 'English'}
          </Button>
          <Button
            variant="quiet"
            onClick={() => {
              setTheme((t) => (t === 'dark' ? 'light' : 'dark'));
            }}
          >
            {theme === 'dark' ? 'Light theme' : 'Dark theme'}
          </Button>
        </div>
      </header>

      <main id="main-content" className="zk-container zk-stack">
        {shortLinkError !== null ? <Banner tone="warning" icon="alert">{shortLinkError}</Banner> : null}

        {route.kind === 'pay' ? (
          <CheckoutScreen
            idText={route.id}
            locale={locale}
            isMirrorFragment={isMirrorRouting}
            apiBaseUrl={apiBaseUrl}
            realtimeBaseUrl={realtimeBaseUrl}
            pipelineOptions={mergedPipelineOptions}
            onOpenRpcPicker={(caip2, name) => {
              setRpcModal({ caip2, name });
            }}
            onNavigate={navigate}
          />
        ) : route.kind === 'order' ? (
          <OrderScreen
            ids={route.ids}
            {...(route.state.opt !== undefined ? { initialOpt: route.state.opt } : {})}
            locale={locale}
            isMirrorFragment={isMirrorRouting}
            apiBaseUrl={apiBaseUrl}
            realtimeBaseUrl={realtimeBaseUrl}
            pipelineOptions={mergedPipelineOptions}
            onOpenRpcPicker={(caip2, name) => {
              setRpcModal({ caip2, name });
            }}
            onNavigate={navigate}
          />
        ) : route.kind === 'explorer_record' ? (
          <ExplorerRecordScreen
            idText={route.id}
            state={route.state}
            locale={locale}
            isMirrorFragment={isMirrorRouting}
            apiBaseUrl={apiBaseUrl}
            pipelineOptions={mergedPipelineOptions}
            onNavigate={navigate}
          />
        ) : route.kind === 'explorer_address' ? (
          <section className="zk-card zk-stack">
            <h1>Address view ({route.family})</h1>
            <p className="zk-mono">{route.address}</p>
            <p className="zk-field__hint">
              A bare address cannot be converted back into a payment record. Paste the full payment
              id to verify the contract anchor or forward funds.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                navigate(formatPayHref('/x', undefined, isMirrorRouting));
              }}
            >
              Back to Explorer
            </Button>
          </section>
        ) : route.kind === 'create' ? (
          <CreateScreen
            isMirrorFragment={isMirrorRouting}
            {...(mergedPipelineOptions.readerOverride !== undefined
              ? { readerOverride: mergedPipelineOptions.readerOverride }
              : {})}
            {...(mergedPipelineOptions.rpcOverrideUrls !== undefined
              ? { rpcOverrideUrls: mergedPipelineOptions.rpcOverrideUrls }
              : {})}
            onNavigate={navigate}
          />
        ) : route.kind === 'short_payment' || route.kind === 'short_order' ? (
          <section className="zk-card zk-stack">
            <h1>Resolving short link...</h1>
            <p className="zk-field__hint">
              Short links redirect once to the full local-first payment URL.
            </p>
          </section>
        ) : (
          <ExplorerHomeScreen
            isMirrorFragment={isMirrorRouting}
            merchantMode={route.state.mode === 'merchant'}
            apiBaseUrl={apiBaseUrl}
            {...(pipelineOptions?.fetchFn !== undefined ? { fetchFn: pipelineOptions.fetchFn } : {})}
            onNavigate={navigate}
          />
        )}
      </main>

      <Dialog
        open={rpcModal !== null}
        onClose={() => {
          setRpcModal(null);
        }}
        title="Change network source"
      >
        {rpcModal !== null ? (
          <RpcPicker
            networkName={rpcModal.name}
            urls={getRpcUrlsForNetwork(rpcModal.caip2)}
            selectedUrl={
              rpcOverrideMap[rpcModal.caip2] ?? getRpcUrlsForNetwork(rpcModal.caip2)[0] ?? ''
            }
            onChange={(url) => {
              saveCustomRpcUrl(rpcModal.caip2, url);
              setRpcOverrideMap((prev) => ({ ...prev, [rpcModal.caip2]: url }));
              setRpcModal(null);
            }}
            onAddCustom={(url) => {
              saveCustomRpcUrl(rpcModal.caip2, url);
              setRpcOverrideMap((prev) => ({ ...prev, [rpcModal.caip2]: url }));
              setRpcModal(null);
            }}
          />
        ) : null}
      </Dialog>
    </UiProvider>
  );
}
