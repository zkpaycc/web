import { WalletIcon } from 'lucide-react';
import { useState } from 'react';
import { SpokenNote } from '../../components/SpokenNote.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useText } from '../../language.tsx';
import type { VerifiedPayment } from '../../pipeline.ts';
import type { BrowserWallet } from '../../wallets/browser-wallets.ts';
import { WalletButtons } from '../../wallets/WalletButtons.tsx';
import { explainWalletError, type WalletProblem } from '../../wallets/wallet-problem.ts';
import { WalletProblemAlert } from '../../wallets/WalletProblemAlert.tsx';
import type { Forward } from './send-forward.ts';

interface WalletActionProps {
  readonly payment: VerifiedPayment;
  readonly wallets: readonly BrowserWallet[];
  readonly label: (wallet: string) => string;
  readonly send: (wallet: BrowserWallet, forward: Forward) => Promise<string>;
  readonly onSent: (hash: string) => void;
}

export function WalletAction({ payment, wallets, label, send, onSent }: WalletActionProps) {
  const { forward: text } = useText();
  const { options } = usePayEnvironment();
  const [asked, setAsked] = useState<{ readonly wallet: BrowserWallet; readonly problem?: WalletProblem }>();
  const isWaiting = asked !== undefined && asked.problem === undefined;

  const ask = async (wallet: BrowserWallet): Promise<void> => {
    setAsked({ wallet });
    try {
      const hash = await send(wallet, { payment, options });
      setAsked(undefined);
      onSent(hash);
    } catch (error) {
      setAsked({ wallet, problem: explainWalletError(error) });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      <WalletButtons
        wallets={wallets}
        actionOf={({ name }) => label(name)}
        busy={isWaiting ? asked.wallet : undefined}
        onChoose={(wallet) => void ask(wallet)}
      />
      {isWaiting ? (
        <SpokenNote variant="info" Icon={WalletIcon} lines={[text.confirm(asked.wallet.name)]} />
      ) : null}
      {asked?.problem === undefined ? null : (
        <WalletProblemAlert
          problem={asked.problem}
          wallet={asked.wallet.name}
          networkName={payment.display.networkName}
          advice={text.failed}
        />
      )}
    </div>
  );
}
