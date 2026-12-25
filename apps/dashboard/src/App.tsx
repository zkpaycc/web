import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactElement,
} from 'react';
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
import { SignInScreen, type SignInReason } from './screens/SignInScreen.tsx';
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

interface SessionState {
  readonly session?: Session;
  /** The last session, when it ended by itself. The same account can go on where it was. */
  readonly ended?: { readonly address: string; readonly reason: SignInReason };
}

function SignedInOrOut({ onAccountLeft }: { readonly onAccountLeft: () => void }): ReactElement {
  const [{ session, ended }, setState] = useState<SessionState>(storedState);

  useLayoutEffect(() => {
    storeSession(session);
  }, [session]);

  const start = (next: Session): void => {
    if (ended !== undefined && ended.address !== next.address) onAccountLeft();
    setState({ session: next });
  };

  if (session === undefined) {
    return (
      <EntryLayout>
        <SignInScreen reason={ended?.reason} onSignedIn={start} />
      </EntryLayout>
    );
  }
  return (
    <SignedIn
      session={session}
      onEnded={(reason) => {
        // The answer to an old request can come when the next session has begun.
        setState((now) =>
          now.session === session ? { ended: { address: session.address, reason } } : now,
        );
      }}
      onSignedOut={() => {
        setState({});
        onAccountLeft();
        openHref(hrefOf({ to: 'signIn' }, false));
      }}
    />
  );
}

function storedState(): SessionState {
  const session = readSession();
  return session === undefined ? {} : { session };
}

interface SignedInProps {
  readonly session: Session;
  readonly onEnded: (reason: SignInReason) => void;
  readonly onSignedOut: () => void;
}

function SignedIn({ session, onEnded, onSignedOut }: SignedInProps): ReactElement {
  const { apiUrl } = useConfig();
  const { token, family, walletKey, address } = session;
  const [client] = useState(
    () =>
      new ApiClient({
        baseUrl: apiUrl,
        token,
        onUnauthorized: () => {
          onEnded('expired');
        },
      }),
  );
  const loading = useLoad('account', (signal) => loadAccount(client, signal));

  const signOut = (): void => {
    onSignedOut();
    void revoke(session, apiUrl);
  };
  const leaveWithWallet = useEffectEvent(() => {
    onEnded('wallet_left');
    void revoke(session, apiUrl);
  });

  useEffect(
    () =>
      watchWallet({ family, key: walletKey }, address, () => {
        leaveWithWallet();
      }),
    [family, walletKey, address],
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

async function revoke({ token }: Session, baseUrl: string): Promise<void> {
  try {
    await new ApiClient({ baseUrl, token }).delete('/v2/auth/session', {
      timeoutMs: REVOKE_TIMEOUT_MS,
    });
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
