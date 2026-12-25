import { createUiStrings, formatLocalTime } from '@zkpay/i18n';
import type { Snapshot } from '@zkpay/registry';
import {
  Banner,
  Button,
  Icon,
  IconButton,
  PolicyLinks,
  SkipLink,
  UiProvider,
  ZkpayLogo,
  type IconName,
} from '@zkpay/ui';
import {
  discoverEip6963Wallets,
  signEvmPersonalMessage,
  watchEvmWalletEvents,
  type Eip1193Provider,
} from '@zkpay/wallets';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import type { Address } from 'viem';
import {
  DashboardApiClient,
  clearSessionStorage,
  loadSessionFromStorage,
  saveSessionToStorage,
  type DashboardSession,
  type DestinationChangeRow,
  type DestinationRecord,
  type MerchantProfile,
} from './api-client.ts';
import { changedAddresses, familyName, shortAccount } from './format.ts';
import { dashboardHref, parseDashboardLocation } from './router.ts';
import { LinksScreen } from './screens/LinksScreen.tsx';
import {
  ApiKeysScreen,
  DestinationsScreen,
  TeamAndSettingsScreen,
  WebhooksScreen,
} from './screens/OperationsScreens.tsx';
import {
  ExceptionsScreen,
  ForwardsLedgerScreen,
  HomeScreen,
  PaymentDetailScreen,
  PaymentsListScreen,
} from './screens/PaymentsAndForwards.tsx';
import { OnboardingScreen, SignInScreen } from './screens/SignInAndOnboarding.tsx';

const DEFAULT_API_URL =
  typeof import.meta.env['VITE_API_URL'] === 'string'
    ? import.meta.env['VITE_API_URL']
    : 'https://api.zkpay.cc';

const DEFAULT_PAY_HOST =
  typeof import.meta.env['VITE_PAY_HOST'] === 'string'
    ? import.meta.env['VITE_PAY_HOST']
    : 'pay.zkpay.cc';

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const CHANGE_VERBS: Readonly<Record<DestinationChangeRow['action'], string>> = {
  add: 'was added',
  change: 'was changed',
  retire: 'was retired',
};
const THEME_STORAGE_KEY = 'zkpay.theme';

function readSavedTheme(): 'system' | 'light' | 'dark' {
  try {
    if (typeof localStorage === 'undefined') return 'system';
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'light' || raw === 'dark' ? raw : 'system';
  } catch {
    return 'system';
  }
}

export interface DashboardAppProps {
  readonly apiBaseUrl?: string;
  readonly payHost?: string;
  readonly initialPath?: string;
  readonly initialSession?: DashboardSession | null;
  readonly initialMerchant?: MerchantProfile | null;
  readonly fetchFn?: typeof fetch;
  readonly evmProviderOverride?: Eip1193Provider;
  readonly signActionOverride?: (message: string) => Promise<string>;
  readonly snapshotOverride?: Snapshot;
}

export function DashboardApp({
  apiBaseUrl = DEFAULT_API_URL,
  payHost = DEFAULT_PAY_HOST,
  initialPath,
  initialSession,
  initialMerchant,
  fetchFn,
  evmProviderOverride,
  signActionOverride,
  snapshotOverride,
}: DashboardAppProps): ReactElement {
  const [loc, setLoc] = useState<{ readonly pathname: string; readonly search: string }>(() => {
    if (initialPath !== undefined) {
      const qIdx = initialPath.indexOf('?');
      return qIdx >= 0
        ? { pathname: initialPath.slice(0, qIdx), search: initialPath.slice(qIdx) }
        : { pathname: initialPath, search: '' };
    }
    return {
      pathname: typeof window !== 'undefined' ? window.location.pathname : '/',
      search: typeof window !== 'undefined' ? window.location.search : '',
    };
  });

  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(readSavedTheme);
  const [session, setSession] = useState<DashboardSession | null>(() =>
    initialSession !== undefined ? initialSession : loadSessionFromStorage(),
  );
  const [merchant, setMerchant] = useState<MerchantProfile | null>(initialMerchant ?? null);
  const [destinations, setDestinations] = useState<readonly DestinationRecord[]>([]);
  const [recentDestChange, setRecentDestChange] = useState<DestinationChangeRow | null>(null);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      if (theme === 'system') document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', theme);
    }
  }, [theme]);

  const isDarkActive =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  const toggleTheme = (): void => {
    const next = isDarkActive ? 'light' : 'dark';
    setTheme(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  };

  const api = useMemo(
    () =>
      new DashboardApiClient({
        baseUrl: apiBaseUrl,
        token: session?.token ?? null,
        ...(fetchFn !== undefined ? { fetchFn } : {}),
      }),
    [apiBaseUrl, session?.token, fetchFn],
  );

  const strings = useMemo(() => createUiStrings('en'), []);
  const parsed = useMemo(
    () => parseDashboardLocation(loc.pathname, loc.search),
    [loc.pathname, loc.search],
  );

  const navigate = useCallback(
    (href: string) => {
      const qIdx = href.indexOf('?');
      const pathname = qIdx >= 0 ? href.slice(0, qIdx) : href;
      const search = qIdx >= 0 ? href.slice(qIdx) : '';
      if (typeof window !== 'undefined' && initialPath === undefined) {
        window.history.pushState(null, '', href);
      }
      setLoc({ pathname, search });
    },
    [initialPath],
  );

  const performLogout = useCallback(async () => {
    try {
      if (session !== null) await api.logout();
    } catch {
      // Best-effort denylist revoke
    }
    api.setToken(null);
    clearSessionStorage();
    setSession(null);
    setMerchant(null);
    setDestinations([]);
    navigate('/signin');
  }, [api, navigate, session]);

  useEffect(() => {
    if (session === null || session.family !== 'eip155') return;
    const provider = evmProviderOverride ?? discoverEip6963Wallets()[0]?.provider;
    if (provider === undefined) return;
    const currentAddr = (session.account.split(':').slice(2).join(':') || session.account).toLowerCase();

    return watchEvmWalletEvents(provider, {
      onAccountsChanged: (accounts) => {
        const next = accounts[0]?.toLowerCase();
        if (next === undefined || next !== currentAddr) {
          void performLogout();
        }
      },
      onChainChanged: () => {
        // Session is bound to account only
      },
      onDisconnect: () => {
        void performLogout();
      },
    });
  }, [session, evmProviderOverride, performLogout]);

  const reloadMerchantData = useCallback(() => {
    if (session === null) return;
    if (merchant === null) {
      void api.getMerchantMe().then(setMerchant).catch(() => {});
    }
    void api
      .listDestinations()
      .then((res) => {
        setDestinations(res.data);
      })
      .catch(() => {});
    void api
      .listDestinationChanges()
      .then((res) => {
        const latest = res.data[0];
        if (latest !== undefined) {
          const age = Date.now() - Date.parse(latest.applied_at);
          setRecentDestChange(age <= SEVEN_DAYS_MS ? latest : null);
        }
      })
      .catch(() => {});
  }, [api, merchant, session]);

  useEffect(() => {
    reloadMerchantData();
  }, [reloadMerchantData]);

  const signAction = useCallback(
    async (message: string): Promise<string> => {
      if (signActionOverride !== undefined) {
        return signActionOverride(message);
      }
      if (session === null) throw new Error('Not signed in');
      const provider = evmProviderOverride ?? discoverEip6963Wallets()[0]?.provider;
      if (provider === undefined) {
        throw new Error('Connect your operational wallet to sign this sensitive action.');
      }
      const addr = (session.account.split(':').slice(2).join(':') || session.account) as Address;
      return signEvmPersonalMessage(provider, addr, message);
    },
    [signActionOverride, session, evmProviderOverride],
  );

  const { testMode, screen } = parsed;
  const isOwner = merchant?.role === 'owner';
  const showShell =
    session !== null &&
    merchant !== null &&
    screen.kind !== 'signin' &&
    screen.kind !== 'onboarding';

  const navBtn = (
    label: string,
    icon: IconName,
    active: boolean,
    path: string,
  ): ReactElement => (
    <button
      key={label}
      type="button"
      className={['zk-dash-nav__item', active ? 'zk-dash-nav__item--active' : '']
        .filter(Boolean)
        .join(' ')}
      aria-current={active ? 'page' : undefined}
      onClick={() => {
        navigate(dashboardHref(path, testMode));
      }}
    >
      <Icon name={icon} className="zk-icon--sm" />
      <span>{label}</span>
    </button>
  );

  if (!showShell) {
    return (
      <UiProvider strings={strings}>
        <div className="zk-dash-shell">
          <SkipLink />
          <main id="main-content" className="zk-auth-shell">
            <div className="zk-auth-card zk-stack">
              <div className="zk-row zk-row--between">
                <span className="zk-brand">
                  <ZkpayLogo />
                  <span className="zk-brand__tag">Dashboard</span>
                </span>
                <IconButton
                  icon={isDarkActive ? 'sun' : 'moon'}
                  label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
                  variant="quiet"
                  className="zk-utility-btn"
                  onClick={toggleTheme}
                />
              </div>

              {session === null || screen.kind === 'signin' ? (
                <SignInScreen
                  api={api}
                  onSignedIn={(nextSession, profile) => {
                    saveSessionToStorage(nextSession);
                    setSession(nextSession);
                    setMerchant(profile);
                    navigate(profile !== null ? dashboardHref('/', testMode) : '/onboarding');
                  }}
                />
              ) : (
                <OnboardingScreen
                  api={api}
                  session={session}
                  payHost={payHost}
                  onSignAction={signAction}
                  onNavigate={navigate}
                />
              )}
            </div>
          </main>
          <PolicyLinks />
        </div>
      </UiProvider>
    );
  }

  return (
    <UiProvider strings={strings}>
      <div className="zk-dash-shell">
        <SkipLink />
        {testMode ? (
          <div className="zk-dash-test-ribbon">
            Test mode: testnet data only. Switch to Live when accepting real payments.
          </div>
        ) : null}

        <div className="zk-dash-body">
          <aside className="zk-dash-sidebar">
            <div className="zk-row zk-row--between">
              <ZkpayLogo />
              {testMode ? (
                <span className="zk-badge zk-badge--testnet">TEST</span>
              ) : (
                <span className="zk-badge zk-badge--success">LIVE</span>
              )}
            </div>

            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                navigate(dashboardHref('/', !testMode));
              }}
            >
              {testMode ? 'Switch to Live' : 'Switch to Test Mode'}
            </Button>

            <nav className="zk-dash-nav" aria-label="Dashboard navigation">
              <span className="zk-dash-nav__section">Overview</span>
              {navBtn('Home', 'home', screen.kind === 'home', '/')}
              {navBtn(
                'Payments',
                'receipt',
                screen.kind === 'payments' || screen.kind === 'payment_detail',
                '/payments',
              )}
              {navBtn('Forwards', 'swap', screen.kind === 'forwards', '/forwards')}
              {navBtn('Exceptions', 'alert', screen.kind === 'exceptions', '/exceptions')}

              <span className="zk-dash-nav__section">Accept Payments</span>
              {navBtn(
                'Links',
                'link',
                screen.kind === 'links' || screen.kind === 'links_new',
                '/links',
              )}

              <span className="zk-dash-nav__section">Developers</span>
              {navBtn('Webhooks', 'webhook', screen.kind === 'webhooks', '/webhooks')}
              {navBtn('API Keys', 'key', screen.kind === 'api_keys', '/developers/keys')}

              <span className="zk-dash-nav__section">Settings</span>
              {navBtn(
                'Destinations',
                'wallet',
                screen.kind === 'destinations' || screen.kind === 'destinations_history',
                '/settings/destinations',
              )}
              {navBtn('Team', 'users', screen.kind === 'team', '/settings/team')}
              {navBtn(
                'Payment settings',
                'settings',
                screen.kind === 'settings_payments',
                '/settings/payments',
              )}
              {navBtn(
                'Recovery kit',
                'download',
                screen.kind === 'recovery_kit',
                '/settings/recovery-kit',
              )}
            </nav>

            <div className="zk-dash-sidebar__foot">
              <div className="zk-row zk-row--between">
                <div className="zk-stack zk-stack--xs">
                  <strong className="zk-text-sm">{merchant.display_name ?? 'Merchant'}</strong>
                  <bdi dir="ltr" translate="no" className="zk-mono zk-field__hint">
                    {shortAccount(session.account)} ({merchant.role})
                  </bdi>
                </div>
                <IconButton
                  icon={isDarkActive ? 'sun' : 'moon'}
                  label={isDarkActive ? 'Switch to light theme' : 'Switch to dark theme'}
                  variant="quiet"
                  className="zk-utility-btn"
                  onClick={toggleTheme}
                />
              </div>
              <Button
                variant="quiet"
                fullWidth
                onClick={() => {
                  void performLogout();
                }}
              >
                <Icon name="logout" className="zk-icon--sm" />
                <span>Sign out</span>
              </Button>
            </div>
          </aside>

          <main id="main-content" className="zk-dash-main zk-stack zk-stack--lg">
            {recentDestChange !== null ? (
              <Banner tone="warning" icon="alert" surface="trust">
                Your address for {familyName(recentDestChange.family)}{' '}
                {CHANGE_VERBS[recentDestChange.action]}:{' '}
                <bdi dir="ltr" className="zk-mono">
                  {changedAddresses(recentDestChange)}
                </bdi>
                , signed by the owner wallet on{' '}
                {formatLocalTime(new Date(recentDestChange.applied_at), 'en')}. Links you already
                shared still pay the address they were created with. Not you? Your owner wallet is no
                longer safe. Stop sharing links from this account and open a new account with a new
                wallet.
              </Banner>
            ) : null}

            {screen.kind === 'payments' ? (
              <PaymentsListScreen
                api={api}
                testMode={testMode}
                searchParams={screen.searchParams}
                destinations={destinations}
                onNavigate={navigate}
              />
            ) : screen.kind === 'payment_detail' ? (
              <PaymentDetailScreen
                api={api}
                paymentId={screen.paymentId}
                payHost={payHost}
                destinations={destinations}
              />
            ) : screen.kind === 'forwards' ? (
              <ForwardsLedgerScreen
                api={api}
                testMode={testMode}
                searchParams={screen.searchParams}
                onNavigate={navigate}
              />
            ) : screen.kind === 'exceptions' ? (
              <ExceptionsScreen
                api={api}
                testMode={testMode}
                payHost={payHost}
                onNavigate={navigate}
              />
            ) : screen.kind === 'links' || screen.kind === 'links_new' ? (
              <LinksScreen
                api={api}
                merchant={merchant}
                destinations={destinations}
                testMode={testMode}
                payHost={payHost}
                createMode={screen.kind === 'links_new'}
                {...(snapshotOverride !== undefined ? { snapshotOverride } : {})}
                onNavigate={navigate}
              />
            ) : screen.kind === 'webhooks' ? (
              <WebhooksScreen
                api={api}
                merchantId={merchant.id}
                isOwner={isOwner}
                onSignAction={signAction}
              />
            ) : screen.kind === 'api_keys' ? (
              <ApiKeysScreen
                api={api}
                isOwner={isOwner}
                testMode={testMode}
                onSignAction={signAction}
              />
            ) : screen.kind === 'destinations' || screen.kind === 'destinations_history' ? (
              <DestinationsScreen
                api={api}
                isOwner={isOwner}
                destinations={destinations}
                historyMode={screen.kind === 'destinations_history'}
                onSignAction={signAction}
                onChanged={reloadMerchantData}
              />
            ) : screen.kind === 'team' ||
              screen.kind === 'settings_payments' ||
              screen.kind === 'recovery_kit' ? (
              <TeamAndSettingsScreen
                api={api}
                merchant={merchant}
                mode={screen.kind}
                testMode={testMode}
                onSignAction={signAction}
              />
            ) : (
              <HomeScreen
                api={api}
                testMode={testMode}
                destinations={destinations}
                onNavigate={navigate}
              />
            )}
          </main>
          <PolicyLinks />
        </div>
      </div>
    </UiProvider>
  );
}
