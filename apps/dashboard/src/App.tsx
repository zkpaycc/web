import { createUiStrings } from '@zkpay/i18n';
import type { Snapshot } from '@zkpay/registry';
import { Banner, Button, SkipLink, UiProvider } from '@zkpay/ui';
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

  const [session, setSession] = useState<DashboardSession | null>(() =>
    initialSession !== undefined ? initialSession : loadSessionFromStorage(),
  );
  const [merchant, setMerchant] = useState<MerchantProfile | null>(initialMerchant ?? null);
  const [destinations, setDestinations] = useState<readonly DestinationRecord[]>([]);
  const [recentDestChange, setRecentDestChange] = useState<DestinationChangeRow | null>(null);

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

  // Listen for EIP-1193 `accountsChanged` / `disconnect` -> immediate logout (`DASH-01`, code review #60)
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
        // Session is bound to account only; chain switch keeps session active (`DASH-01`)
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
        setDestinations(res.items);
      })
      .catch(() => {});
    void api
      .listDestinationChanges()
      .then((res) => {
        const latest = res.items[0];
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

  return (
    <UiProvider strings={strings}>
      <SkipLink />
      <header className="zk-container zk-row">
        <strong>zkpay Dashboard</strong>
        {testMode ? <span className="zk-badge">TEST MODE</span> : null}

        {session !== null && merchant !== null ? (
          <nav className="zk-row" aria-label="Dashboard navigation">
            <Button
              variant={screen.kind === 'home' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/', testMode));
              }}
            >
              Home
            </Button>
            <Button
              variant={screen.kind === 'payments' || screen.kind === 'payment_detail' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/payments', testMode));
              }}
            >
              Payments
            </Button>
            <Button
              variant={screen.kind === 'forwards' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/forwards', testMode));
              }}
            >
              Forwards
            </Button>
            <Button
              variant={screen.kind === 'exceptions' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/exceptions', testMode));
              }}
            >
              Exceptions
            </Button>
            <Button
              variant={screen.kind === 'links' || screen.kind === 'links_new' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/links', testMode));
              }}
            >
              Links
            </Button>
            <Button
              variant={screen.kind === 'webhooks' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/webhooks', testMode));
              }}
            >
              Webhooks
            </Button>
            <Button
              variant={screen.kind === 'api_keys' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/developers/keys', testMode));
              }}
            >
              API Keys
            </Button>
            <Button
              variant={screen.kind === 'destinations' || screen.kind === 'destinations_history' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/settings/destinations', testMode));
              }}
            >
              Destinations
            </Button>
            <Button
              variant={screen.kind === 'team' ? 'primary' : 'quiet'}
              onClick={() => {
                navigate(dashboardHref('/settings/team', testMode));
              }}
            >
              Team
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                navigate(dashboardHref('/', !testMode));
              }}
            >
              {testMode ? 'Switch to Live' : 'Switch to Test Mode'}
            </Button>
            <Button
              variant="quiet"
              onClick={() => {
                void performLogout();
              }}
            >
              Sign out
            </Button>
          </nav>
        ) : null}
      </header>

      <main id="main-content" className="zk-container zk-stack">
        {/* 7-day Destination Change Trust Notice visible on every route for every role (`DASH-03`, `D-171`) */}
        {session !== null && recentDestChange !== null ? (
          <Banner tone="warning" icon="alert" surface="trust">
            Payout address for {recentDestChange.family} ({recentDestChange.action}):{' '}
            <bdi dir="ltr" className="zk-mono">
              {recentDestChange.old_caip10 ?? 'none'} -&gt; {recentDestChange.new_caip10 ?? 'retired'}
            </bdi>{' '}
            signed by {recentDestChange.signed_by} on {recentDestChange.applied_at}. Not you? Your
            owner wallet is no longer safe — stop sharing links from this account and open a new
            account with a new wallet.
          </Banner>
        ) : null}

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
        ) : screen.kind === 'onboarding' || merchant === null ? (
          <OnboardingScreen
            api={api}
            session={session}
            payHost={payHost}
            onSignAction={signAction}
            onNavigate={navigate}
          />
        ) : screen.kind === 'payments' ? (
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
            digest={screen.digest}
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
          <WebhooksScreen api={api} isOwner={isOwner} onSignAction={signAction} />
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
    </UiProvider>
  );
}
