import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { ArrowLeftIcon } from 'lucide-react';
import type { ReactNode } from 'react';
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
  readonly popupBridge: PopupBridge;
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
  popupBridge,
  onOpenReceipt,
  payCard,
  payAgain,
}: OneTimeCheckoutProps) {
  const { fastReturn: fastText, wallet: walletText } = useText();
  const { display } = terms;
  const { controls } = progress;
  const allowLocalhost = live === null ? import.meta.env.DEV : import.meta.env.DEV || !live.livemode;
  const cancelLink =
    live?.cancel_url == null ? undefined : validateReturnUrl(live.cancel_url, { allowLocalhost });

  if (isOnItsWay && sent !== undefined) {
    return (
      <>
        <SentCard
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
      {isWaiting && (popupBridge.active || cancelLink?.ok === true) ? (
        <div>
          {popupBridge.active ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                popupBridge.send('cancelled', live);
                window.close();
              }}
            >
              <ArrowLeftIcon />
              {fastText.backTo(popupBridge.host ?? 'merchant')}
            </Button>
          ) : cancelLink?.ok === true ? (
            <a href={cancelLink.url} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
              <ArrowLeftIcon />
              {fastText.backTo(cancelLink.domain.hostname)}
            </a>
          ) : null}
        </div>
      ) : null}
      {known === undefined || isWaiting ? null : (
        <PaymentStatus
          payment={known}
          live={live}
          progress={progress}
          answers={answers}
          popupBridge={popupBridge}
          onOpenReceipt={onOpenReceipt}
        />
      )}
      {controls === 'open' ? payCard : null}
      {controls === 'folded' ? payAgain : null}
    </>
  );
}
