import { Banner, Button, ChainMark } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { ApiClient, ApiError } from '../api/client.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useConfig } from '../config.ts';
import { isDeclined } from '../error-message.ts';
import { FAMILY_IDS, familyName, walletExamples, type Family } from '../families.ts';
import { useAction } from '../hooks/use-action.ts';
import { useLocation } from '../router.ts';
import type { Session } from '../session/session.ts';
import { signIn } from '../session/sign-in.ts';
import { findWallets, type Wallet } from '../wallets.ts';
import { OperationalWalletNote } from './OperationalWalletNote.tsx';

/** Why somebody who was signed in has to sign in again. */
export type SignInReason = keyof typeof REASONS;

export interface SignInScreenProps {
  readonly reason: SignInReason | undefined;
  readonly onSignedIn: (session: Session) => void;
}

const REASONS = {
  expired: 'Your session has ended. Sign in again to go on.',
  wallet_left: 'Your wallet left the account you signed in with. Sign in again to go on.',
} as const;

const MARKS: Readonly<Record<Family, string>> = {
  eip155: 'Ethereum',
  solana: 'Solana',
  sui: 'Sui',
};

export function SignInScreen({ reason, onSignedIn }: SignInScreenProps): ReactElement {
  const { apiUrl, registry } = useConfig();
  const { name } = useLocation();
  const [choice, setChoice] = useState<readonly Wallet[]>([]);

  const enter = useAction(async (wallets: readonly Wallet[], family: Family) => {
    const [first, ...others] = wallets;
    if (first === undefined) {
      throw new Error(`No ${familyName(family)} wallet found. Install ${walletExamples(family)}.`);
    }
    setChoice(others.length === 0 ? [] : wallets);
    if (others.length > 0) return;
    onSignedIn(await signInWith(new ApiClient({ baseUrl: apiUrl }), first, registry));
  });

  return (
    <section className="zk-card zk-card--elevated zk-stack">
      <title>Sign in - zkpay dashboard</title>
      <div className="zk-stack zk-stack--xs">
        <h1>Sign in to zkpay Dashboard</h1>
        <p className="zk-field__hint">
          Sign in with an operational wallet. There is no password, and zkpay never holds or controls
          your money.
        </p>
      </div>
      {reason === undefined ? null : (
        <Banner tone="info" icon="clock">
          {REASONS[reason]}
        </Banner>
      )}
      {name === 'acceptInvite' ? (
        <Banner tone="info" icon="users">
          You were invited to a team. Sign in with the wallet that was invited.
        </Banner>
      ) : null}
      <OperationalWalletNote />
      <div className="zk-stack zk-stack--sm">
        {FAMILY_IDS.map((family) => (
          <Button
            key={family}
            variant={family === 'eip155' ? 'primary' : 'secondary'}
            fullWidth
            busy={enter.busy}
            onClick={() => {
              enter.run(findWallets(family), family);
            }}
          >
            <ChainMark networkName={MARKS[family]} />
            <span>Sign in with {familyName(family)} wallet</span>
          </Button>
        ))}
      </div>
      {choice.length === 0 ? null : (
        <fieldset className="zk-stack zk-stack--sm">
          <legend>Which wallet?</legend>
          {choice.map((wallet) => (
            <Button
              key={wallet.key}
              fullWidth
              busy={enter.busy}
              onClick={() => {
                enter.run([wallet], wallet.family);
              }}
            >
              {wallet.name}
            </Button>
          ))}
        </fieldset>
      )}
      <p className="zk-field__hint">
        A Ledger behind a Solana wallet may not be able to sign in. Use another wallet here, and keep
        the Ledger as the address that receives your money.
      </p>
      <ErrorNotice message={enter.error} />
    </section>
  );
}

async function signInWith(...args: Parameters<typeof signIn>): Promise<Session> {
  try {
    return await signIn(...args);
  } catch (cause) {
    if (isDeclined(cause)) {
      throw new Error('You declined it in your wallet. Try again when you are ready.', { cause });
    }
    if (cause instanceof ApiError && cause.status === 401) {
      throw new Error('Sign-in failed. Try again.', { cause });
    }
    throw cause;
  }
}
