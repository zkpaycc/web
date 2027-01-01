import type { Payment } from '@zkpay/sdk';
import type { ReactNode } from 'react';
import { PaymentContextBar } from '../components/PaymentContextBar.tsx';
import { SentCard } from '../components/SentCard.tsx';
import { useText } from '../language.tsx';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { PaymentStatus } from './PaymentStatus.tsx';
import type { SentPayment, SentTxState } from './sent-tx.ts';
import type { ShopExit } from './shop-exit.ts';
import type { StatusAnswers } from './status-text.ts';
import type { AutoReturn } from './use-auto-return.ts';

interface OneTimeCheckoutProps {
  readonly terms: PaymentTerms;
  readonly known: VerifiedPayment | undefined;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly isWaiting: boolean;
  readonly sent: SentPayment | undefined;
  readonly sentTxState?: SentTxState | undefined;
  readonly isOnItsWay: boolean;
  readonly hasTransitioned?: boolean | undefined;
  readonly exit: ShopExit | undefined;
  readonly shopBar: ReactNode;
  readonly autoReturn: AutoReturn;
  readonly onOpenReceipt: () => void;
  readonly payCard: ReactNode;
  readonly payAgain: ReactNode;
}

export function OneTimeCheckout({
  terms,
  known,
  live,
  progress,
  answers,
  isWaiting,
  sent,
  sentTxState,
  isOnItsWay,
  hasTransitioned = false,
  exit,
  shopBar,
  autoReturn,
  onOpenReceipt,
  payCard,
  payAgain,
}: OneTimeCheckoutProps) {
  const { wallet: walletText } = useText();
  const { display } = terms;
  const { controls } = progress;
  const header = (
    <>
      {shopBar}
      <PaymentContextBar terms={terms} amount={terms.decoded.terms.amount} />
    </>
  );

  if (isOnItsWay && sent !== undefined) {
    return (
      <>
        <SentCard
          key={sent.nth}
          header={header}
          grounded={sentTxState?.kind !== 'failed'}
          animate={hasTransitioned}
          heading={walletText.sent(sent.wallet)}
          next={walletText.sentNext}
          caip2={display.caip2}
          networkName={display.networkName}
          hash={sent.hash}
          txState={sentTxState}
        />
        {sentTxState?.kind === 'failed' ? payCard : payAgain}
      </>
    );
  }
  return (
    <>
      {known === undefined || isWaiting ? null : (
        <PaymentStatus
          payment={known}
          live={live}
          progress={progress}
          answers={answers}
          header={header}
          grounded={controls !== 'open'}
          animate={hasTransitioned}
          exit={exit}
          autoReturn={autoReturn}
          onOpenReceipt={onOpenReceipt}
        />
      )}
      {controls === 'open' ? payCard : null}
      {controls === 'folded' ? payAgain : null}
    </>
  );
}
