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
  Icon,
  IconButton,
  RpcPicker,
  SkipLink,
  UiProvider,
  ZkpayLogo,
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
const THEME_STORAGE_KEY = 'zkpay.theme';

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

function readSavedTheme(): 'system' | 'light' | 'dark' {
  try {
    if (typeof localStorage === 'undefined') return 'system';
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

function saveSelectedTheme(theme: 'system' | 'light' | 'dark'): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (theme === 'system') localStorage.removeItem(THEME_STORAGE_KEY);
    else localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export interface PayAppProps {
  readonly initialPathname?: string;
  readonly initialHash?: string;
  readonly apiBaseUrl?: string | null;
  readonly realtimeBaseUrl?: string | null;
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
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(readSavedTheme);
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

  const routeKind = parsed.route.kind;
  const routeKey = parsed.route.kind === 'short_order' ? parsed.route.handle : '';

  useEffect(() => {
    if (routeKind !== 'short_order') return;
    if (apiBaseUrl === null || apiBaseUrl.length === 0) {
      setShortLinkError('Order short links require zkpay API. Use the full /o#<ids> link offline.');
      return;
    }
    const fetchFn = pipelineOptions?.fetchFn ?? globalThis.fetch;
    const base = apiBaseUrl.replace(/\/$/, '');
    let cancelled = false;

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
  const isCheckoutRoute =
    route.kind === 'pay' || route.kind === 'order' || route.kind === 'short_order';

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = (): void => {
    const next = isDarkActive ? 'light' : 'dark';
    setTheme(next);
    saveSelectedTheme(next);
  };

  return (
    <UiProvider strings={strings}>
      <div className="zk-app">
        <SkipLink />

        <header className={isCheckoutRoute ? 'zk-topbar zk-topbar--checkout' : 'zk-topbar'}>
          <div className="zk-topbar__inner">
            <div className="zk-row">
              {isCheckoutRoute ? (
                <span className="zk-brand">
                  <ZkpayLogo />
                  <span>zkpay</span>
                </span>
              ) : (
                <button
                  type="button"
                  className="zk-brand"
                  onClick={() => {
                    navigate(formatPayHref('/x', undefined, isMirrorRouting));
                  }}
                >
                  <ZkpayLogo />
                  <span>zkpay</span>
                </button>
              )}

              {!isCheckoutRoute ? (
                <nav className="zk-nav-pills" aria-label="Main navigation">
                  <button
                    type="button"
                    className={[
                      'zk-nav-pill',
                      route.kind === 'home' ||
                      route.kind === 'explorer_home' ||
                      route.kind === 'explorer_record' ||
                      route.kind === 'explorer_address'
                        ? 'zk-nav-pill--active'
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      navigate(formatPayHref('/x', undefined, isMirrorRouting));
                    }}
                  >
                    Explorer
                  </button>
                  <button
                    type="button"
                    className={[
                      'zk-nav-pill',
                      route.kind === 'create' ? 'zk-nav-pill--active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onClick={() => {
                      navigate(formatPayHref('/new', undefined, isMirrorRouting));
                    }}
                  >
                    Create link
                  </button>
                </nav>
              ) : null}
            </div>

            <div className="zk-utility-bar">
              <Button
                variant="quiet"
                className="zk-utility-btn"
                onClick={() => {
                  setLocale((l) => {
                    const next: SupportedLocale = l === 'en' ? 'ar' : 'en';
                    saveSelectedLocale(next);
                    return next;
                  });
                }}
              >
                <Icon name="globe" className="zk-icon--sm" />
                <span>{locale === 'en' ? 'العربية' : 'English'}</span>
              </Button>
              <IconButton
                icon={isDarkActive ? 'sun' : 'moon'}
                label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
                variant="quiet"
                className="zk-utility-btn"
                onClick={toggleTheme}
              />
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className={[
            'zk-container',
            isCheckoutRoute ? 'zk-container--checkout' : '',
            route.kind === 'create' ? 'zk-container--narrow' : '',
            'zk-stack',
          ]
            .filter(Boolean)
            .join(' ')}
        >
          {shortLinkError !== null ? (
            <Banner tone="warning" icon="alert">
              {shortLinkError}
            </Banner>
          ) : null}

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
            <section className="zk-card zk-card--elevated zk-stack">
              <h1>Address view ({route.family})</h1>
              <p className="zk-mono">{route.address}</p>
              <p className="zk-field__hint">
                A bare address cannot be converted back into a payment record. Paste the full payment
                id to verify the contract anchor or forward funds.
              </p>
              <div>
                <Button
                  variant="secondary"
                  onClick={() => {
                    navigate(formatPayHref('/x', undefined, isMirrorRouting));
                  }}
                >
                  Back to Explorer
                </Button>
              </div>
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
          ) : route.kind === 'short_order' ? (
            <section className="zk-skeleton-card zk-stack">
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
      </div>
    </UiProvider>
  );
}
