import type { Payment } from '@zkpay/sdk';
import type { ReactNode } from 'react';
import { PaymentContextBar } from '../components/PaymentContextBar.tsx';
import { SentCard } from '../components/SentCard.tsx';
import { useText } from '../language.tsx';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { PaymentStatus } from './PaymentStatus.tsx';
import type { PopupBridge } from './popup-bridge.ts';
import type { SentTxState } from './sent-tx.ts';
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
  readonly sentTxState?: SentTxState | undefined;
  readonly isOnItsWay: boolean;
  readonly hasTransitioned?: boolean | undefined;
  readonly popupBridge: PopupBridge;
  readonly autoPaused?: boolean | undefined;
  readonly onPauseAuto?: (() => void) | undefined;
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
  popupBridge,
  autoPaused,
  onPauseAuto,
  onOpenReceipt,
  payCard,
  payAgain,
}: OneTimeCheckoutProps) {
  const { wallet: walletText } = useText();
  const { display } = terms;
  const { controls } = progress;
  const contextBar = (
    <PaymentContextBar
      terms={terms}
      amount={terms.decoded.terms.amount ?? (progress.received > 0n ? progress.received : undefined)}
    />
  );

  if (isOnItsWay && sent !== undefined) {
    return (
      <>
        <SentCard
          header={contextBar}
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
          header={contextBar}
          grounded={controls !== 'open'}
          animate={hasTransitioned}
          popupBridge={popupBridge}
          autoPaused={autoPaused}
          onPauseAuto={onPauseAuto}
          onOpenReceipt={onOpenReceipt}
        />
      )}
      {controls === 'open' ? payCard : null}
      {controls === 'folded' ? payAgain : null}
    </>
  );
}
