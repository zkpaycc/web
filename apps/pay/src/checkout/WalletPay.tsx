import { markedGroup } from '@zkpay/core';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { CircleCheckIcon, WalletIcon } from 'lucide-react';
import { useState } from 'react';
import { SpokenNote } from '../components/SpokenNote.tsx';
import { shorten } from '../components/TransactionLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, type Language } from '../language.tsx';
import { coinName, formatMoney } from '../money.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import type { BrowserWallet } from '../wallets/browser-wallets.ts';
import { explainWalletError, type WalletProblem } from '../wallets/wallet-problem.ts';
import { WalletButtons } from '../wallets/WalletButtons.tsx';
import { WalletProblemAlert } from '../wallets/WalletProblemAlert.tsx';
import { sendPayment } from './send-payment.ts';

function actionOf(
  { name, connection }: BrowserWallet,
  { display, coin }: PaymentTerms,
  amount: bigint | undefined,
  language: Language,
): string {
  const { wallet: text } = language.text;
  if (connection?.isOnNetwork === false) return text.switchTo(name, display.networkName);
  return text.pay(amount === undefined ? coinName(coin, language) : formatMoney(amount, coin, language), name);
}

type Notice =
  | { readonly kind: 'confirm'; readonly wallet: BrowserWallet }
  | { readonly kind: 'switched'; readonly wallet: BrowserWallet }
  | { readonly kind: 'problem'; readonly wallet: BrowserWallet; readonly problem: WalletProblem };

interface WalletNoticeProps {
  readonly notice: Notice;
  readonly payment: VerifiedPayment;
}

function WalletNotice({ notice, payment }: WalletNoticeProps) {
  const language = useLanguage();
  const { wallet: text } = language.text;
  const { name } = notice.wallet;
  const { networkName } = payment.display;

  if (notice.kind === 'confirm') {
    const { groups, index } = markedGroup(payment.deposit.address);
    return <SpokenNote variant="info" Icon={WalletIcon} lines={[text.confirm(name, groups[index] ?? '')]} />;
  }
  if (notice.kind === 'switched') {
    return <SpokenNote variant="success" Icon={CircleCheckIcon} lines={[text.switched(name, networkName)]} />;
  }
  return <WalletProblemAlert problem={notice.problem} wallet={name} networkName={networkName} advice={text.failed} />;
}

export interface SentTransfer {
  readonly wallet: string;
  readonly hash: string;
}

interface WalletPayProps {
  readonly terms: PaymentTerms;
  readonly wallets: readonly BrowserWallet[];
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
  readonly obstacle?: string | undefined;
  readonly onSent: (transfer: SentTransfer) => void;
}

export function WalletPay({ terms, wallets, payment, amount, obstacle, onSent }: WalletPayProps) {
  const language = useLanguage();
  const { wallet: text } = language.text;
  const { options } = usePayEnvironment();
  const [notice, setNotice] = useState<Notice>();
  const [main] = wallets;
  if (main === undefined) return null;

  const hint = obstacle ?? (amount === undefined ? text.amountFirst : undefined);

  const pay = async (wallet: BrowserWallet): Promise<void> => {
    if (payment === undefined || amount === undefined) return;
    setNotice({ kind: 'confirm', wallet });
    try {
      const outcome = await sendPayment(wallet, { payment, amount, options });
      if (outcome.kind === 'switched') {
        setNotice({ kind: 'switched', wallet });
        return;
      }
      setNotice(undefined);
      onSent({ wallet: wallet.name, hash: outcome.hash });
    } catch (error) {
      setNotice({ kind: 'problem', wallet, problem: explainWalletError(error) });
    }
  };

  return (
    <section aria-label={text.heading} data-pay-control="true" className="flex flex-col gap-3">
      <WalletButtons
        wallets={wallets}
        actionOf={(wallet) => actionOf(wallet, terms, amount, language)}
        isDisabled={payment === undefined || hint !== undefined}
        busy={notice?.kind === 'confirm' ? notice.wallet : undefined}
        onChoose={(wallet) => void pay(wallet)}
      />
      {hint === undefined ? null : <p className="text-sm text-pretty text-muted-foreground">{hint}</p>}
      {notice === undefined || payment === undefined ? null : <WalletNotice notice={notice} payment={payment} />}
      <div className="flex flex-col gap-1 text-sm text-pretty text-muted-foreground">
        {main.connection === undefined ? (
          <p>{text.connectFirst}</p>
        ) : (
          <p>
            {text.payingFrom} <CopyValue className="text-foreground">{shorten(main.connection.address)}</CopyValue>
            {main.connection.isOnNetwork ? null : ` (${text.onAnotherNetwork})`}
          </p>
        )}
        <p>{text.plainTransfer}</p>
      </div>
    </section>
  );
}
