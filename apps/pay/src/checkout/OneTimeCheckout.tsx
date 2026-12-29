import type { Payment } from '@zkpay/sdk';
import type { ReactNode } from 'react';
import { SentCard } from '../components/SentCard.tsx';
import { useText } from '../language.tsx';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { PaymentStatus } from './PaymentStatus.tsx';
import type { StatusAnswers } from './status-text.ts';
import type { SentTransfer } from './WalletPay.tsx';

interface OneTimeCheckoutProps {
  readonly terms: PaymentTerms;
  readonly known: VerifiedPayment | undefined;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly isWaiting: boolean;
  readonly sent: SentTransfer | undefined;
  readonly isOnItsWay: boolean;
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
  isOnItsWay,
  payCard,
  payAgain,
}: OneTimeCheckoutProps) {
  const { wallet: walletText } = useText();
  const { display } = terms;
  const { controls } = progress;

  if (isOnItsWay && sent !== undefined) {
    return (
      <>
        <SentCard
          heading={walletText.sent(sent.wallet)}
          next={walletText.sentNext}
          caip2={display.caip2}
          hash={sent.hash}
        />
        {payAgain}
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
        />
      )}
      {controls === 'open' ? payCard : null}
      {controls === 'folded' ? payAgain : null}
    </>
  );
}
