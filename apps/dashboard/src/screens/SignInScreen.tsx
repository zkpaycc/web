import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ClockIcon, UsersIcon } from 'lucide-react';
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
import { findWallets, rememberWallet, useWarmWalletStores, type Wallet } from '../wallets.ts';
import { OperationalWalletNote } from './OperationalWalletNote.tsx';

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
  useWarmWalletStores();

  const enter = useAction(async (wallets: readonly Wallet[], family: Family) => {
    const [first, ...others] = wallets;
    if (first === undefined) {
      throw new Error(`No ${familyName(family)} wallet found. Install ${walletExamples(family)}.`);
    }
    setChoice(others.length === 0 ? [] : wallets);
    if (others.length > 0) return;
    const session = await signInWith(new ApiClient({ baseUrl: apiUrl }), first, registry);
    rememberWallet(first.family, first.preferenceKey);
    onSignedIn(session);
  });

  return (
    <Card className="rounded-3xl shadow-stage">
      <title>Sign in - zkpay dashboard</title>
      <CardHeader>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Sign in to the zkpay dashboard
        </CardTitle>
        <CardDescription>
          Sign in with your wallet. There is no password, and zkpay never holds or controls your
          money.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        {reason === undefined ? null : (
          <Alert variant="info">
            <ClockIcon />
            <AlertDescription>{REASONS[reason]}</AlertDescription>
          </Alert>
        )}
        {name === 'acceptInvite' ? (
          <Alert variant="info">
            <UsersIcon />
            <AlertDescription>
              You were invited to a team. Sign in with the wallet that was invited.
            </AlertDescription>
          </Alert>
        ) : null}
        <OperationalWalletNote />
        <div className="flex flex-col gap-2.5">
          {FAMILY_IDS.map((family) => (
            <Button
              key={family}
              variant={family === 'eip155' ? 'default' : 'outline'}
              className="w-full"
              busy={enter.busy}
              onClick={() => {
                enter.run(findWallets(family), family);
              }}
            >
              <ChainMark network={MARKS[family]} className="size-5" />
              <span>Sign in with {familyName(family)} wallet</span>
            </Button>
          ))}
        </div>
        {choice.length === 0 ? null : (
          <fieldset className="flex flex-col gap-2 rounded-xl border bg-muted p-4">
            <legend className="px-1 text-sm font-medium">Which wallet?</legend>
            {choice.map((wallet) => (
              <Button
                key={wallet.key}
                variant="outline"
                className="w-full"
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
        <p className="text-xs text-pretty text-muted-foreground">
          A Ledger behind a Solana wallet may not be able to sign in. Use another wallet here, and
          keep the Ledger as the address that receives your money.
        </p>
        <ErrorNotice message={enter.error} />
      </CardContent>
    </Card>
  );
}

async function signInWith(...args: Parameters<typeof signIn>): Promise<Session> {
  try {
    return await signIn(...args);
  } catch (cause) {
    if (isDeclined(cause)) {
      throw new Error('You declined it in your wallet. Try again when you are ready.', { cause });
    }
    if (cause instanceof ApiError && cause.status === 401 && cause.code !== 'signin_chain_unsupported') {
      throw new Error('Sign-in failed. Try again.', { cause });
    }
    throw cause;
  }
}
