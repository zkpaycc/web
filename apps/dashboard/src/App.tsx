import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { AccountContext, type Account } from './account/account.ts';
import { loadAccount, type AccountState } from './account/load-account.ts';
import { UnsavedKeysContext, useUnsavedKeysStore } from './account/unsaved-keys.tsx';
import { ApiClient } from './api/client.ts';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { Loaded } from './components/Loaded.tsx';
import { ConfigContext, useConfig, type Config } from './config.ts';
import { useLoad } from './hooks/use-load.ts';
import { EntryLayout } from './layout/EntryLayout.tsx';
import { Shell } from './layout/Shell.tsx';
import { SignOutButton } from './layout/SignOutButton.tsx';
import { useOwnerSignature } from './owner-actions/OwnerSignature.tsx';
import { hrefOf, openHref, useLocation } from './router.ts';
import { AcceptInviteScreen } from './screens/AcceptInviteScreen.tsx';
import { CreateAccountScreen } from './screens/CreateAccountScreen.tsx';
import { OnboardingScreen } from './screens/OnboardingScreen.tsx';
import { Screen } from './screens/Screen.tsx';
import { SignInScreen } from './screens/SignInScreen.tsx';
import { readSession, storeSession, type Session } from './session/session.ts';
import { watchWallet } from './wallets.ts';

const REVOKE_TIMEOUT_MS = 5_000;

export function DashboardApp({ config }: { readonly config: Config }): ReactElement {
  const strings = useMemo(() => createUiStrings('en'), []);
  const unsavedKeys = useUnsavedKeysStore();
  return (
    <UiProvider strings={strings}>
      <ConfigContext value={config}>
        <UnsavedKeysContext value={unsavedKeys}>
          <ErrorBoundary>
            <SignedInOrOut onAccountLeft={unsavedKeys.forgetAll} />
          </ErrorBoundary>
        </UnsavedKeysContext>
      </ConfigContext>
    </UiProvider>
  );
}

function SignedInOrOut({ onAccountLeft }: { readonly onAccountLeft: () => void }): ReactElement {
  const [session, setSession] = useState(readSession);
  const [expired, setExpired] = useState<Session>();

  const start = (next: Session): void => {
    if (expired !== undefined && expired.address !== next.address) onAccountLeft();
    setExpired(undefined);
    storeSession(next);
    setSession(next);
  };

  if (session === undefined) {
    return (
      <EntryLayout>
        <SignInScreen hasExpired={expired !== undefined} onSignedIn={start} />
      </EntryLayout>
    );
  }
  return (
    <SignedIn
      key={session.token}
      session={session}
      onExpired={() => {
        storeSession(undefined);
        setSession(undefined);
        setExpired(session);
      }}
      onSignedOut={() => {
        storeSession(undefined);
        setSession(undefined);
        onAccountLeft();
        openHref(hrefOf({ to: 'signIn' }, false));
      }}
    />
  );
}

interface SignedInProps {
  readonly session: Session;
  readonly onExpired: () => void;
  readonly onSignedOut: () => void;
}

function SignedIn({ session, onExpired, onSignedOut }: SignedInProps): ReactElement {
  const { apiUrl } = useConfig();
  const { token, family, walletKey, address } = session;
  const [client] = useState(
    () => new ApiClient({ baseUrl: apiUrl, token, onUnauthorized: onExpired }),
  );
  const loading = useLoad('account', (signal) => loadAccount(client, signal));

  const signOut = useCallback(() => {
    onSignedOut();
    void revoke(new ApiClient({ baseUrl: apiUrl, token }));
  }, [apiUrl, onSignedOut, token]);

  useEffect(
    () => watchWallet({ family, key: walletKey }, address, signOut),
    [family, walletKey, address, signOut],
  );

  if (loading.state.status !== 'ready') {
    return (
      <EntryLayout>
        <Loaded loading={loading}>{() => null}</Loaded>
        <SignOutButton onSignOut={signOut} />
      </EntryLayout>
    );
  }
  return (
    <Entered
      client={client}
      session={session}
      state={loading.state.data}
      reload={loading.reload}
      onSignOut={signOut}
    />
  );
}

async function revoke(client: ApiClient): Promise<void> {
  try {
    await client.delete('/v2/auth/session', { timeoutMs: REVOKE_TIMEOUT_MS });
  } catch {
    // This browser has already forgotten the token, and it runs out by itself.
  }
}

interface EnteredProps {
  readonly client: ApiClient;
  readonly session: Session;
  readonly state: AccountState;
  readonly reload: () => Promise<void>;
  readonly onSignOut: () => void;
}

function Entered({ client, session, state, reload, onSignOut }: EnteredProps): ReactElement {
  const { name, query } = useLocation();
  const invite = name === 'acceptInvite' ? query.get('invite') : null;
  if (state.stage === 'no_account') {
    return (
      <EntryLayout>
        {invite === null ? (
          <CreateAccountScreen client={client} session={session} onCreated={reload} />
        ) : (
          <AcceptInviteScreen
            key={invite}
            inviteId={invite}
            client={client}
            session={session}
            onJoined={reload}
          />
        )}
        <SignOutButton onSignOut={onSignOut} />
      </EntryLayout>
    );
  }
  return (
    <WithAccount client={client} session={session} state={state} reload={reload}>
      {state.stage === 'no_destination' ? (
        <EntryLayout>
          <OnboardingScreen />
          <SignOutButton onSignOut={onSignOut} />
        </EntryLayout>
      ) : (
        <Shell onSignOut={onSignOut}>
          <Screen />
        </Shell>
      )}
    </WithAccount>
  );
}

interface WithAccountProps extends Omit<EnteredProps, 'state' | 'onSignOut'> {
  readonly state: Exclude<AccountState, { readonly stage: 'no_account' }>;
  readonly children: ReactElement;
}

function WithAccount({
  client,
  session,
  state,
  reload,
  children,
}: WithAccountProps): ReactElement {
  const { merchant, destinations, changes } = state;
  const { signAsOwner, dialog } = useOwnerSignature(client, merchant, session);
  const account = useMemo<Account>(
    () => ({
      client,
      session,
      merchant,
      isOwner: merchant.role === 'owner',
      destinations,
      changes,
      reload,
      signAsOwner,
    }),
    [client, session, merchant, destinations, changes, reload, signAsOwner],
  );
  return (
    <AccountContext value={account}>
      {children}
      {dialog}
    </AccountContext>
  );
}
