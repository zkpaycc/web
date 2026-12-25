import type { StatusText } from '@zkpay/i18n';
import { Button } from '@zkpay/ui/components/button';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { ChevronDownIcon, SendIcon } from 'lucide-react';
import { lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { NetworkDown } from '../components/NetworkDown.tsx';
import { StatusCard } from '../components/StatusCard.tsx';
import { TransactionLink } from '../components/TransactionLink.tsx';
import { UncheckedAddress } from '../components/UncheckedAddress.tsx';
import { useFocusAfterAlert } from '../components/use-focus-after-alert.ts';
import { usePageTitle, useLanguage } from '../language.tsx';
import { describeRequest } from '../money.ts';
import { progressOf } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { LoadBoundary } from '../shell/LoadBoundary.tsx';
import type { Retry } from '../use-verification.ts';
import { useBrowserWallets } from '../wallets/browser-wallets.ts';
import { Arrivals } from './Arrivals.tsx';
import { PayCard } from './PayCard.tsx';
import { PaymentStatus } from './PaymentStatus.tsx';
import { describeStatus, type StatusAnswers } from './status-text.ts';
import { StatusLine } from './StatusLine.tsx';
import { useLivePayment } from './use-live-payment.ts';
import type { SentTransfer } from './WalletPay.tsx';
import { Warnings } from './Warnings.tsx';

const CheckoutFooter = lazy(() => import('./CheckoutFooter.tsx'));

function useStatusNews(state: string | undefined, { happened, next }: StatusText): void {
  const announce = useAnnounce();
  const lastState = useRef(state);
  useEffect(() => {
    const isNews = lastState.current !== undefined && lastState.current !== state;
    lastState.current = state;
    if (isNews) announce(`${happened}. ${next}`);
  }, [state, happened, next, announce]);
}

function useFirstKnown<Value>(value: Value | undefined): Value | undefined {
  const [first, setFirst] = useState(value);
  if (first === undefined && value !== undefined) setFirst(value);
  return first;
}

interface PayAgainProps {
  readonly label: string;
  readonly hint?: string;
  readonly children: ReactNode;
}

function PayAgain({ label, hint, children }: PayAgainProps) {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Button
          variant="outline"
          aria-expanded={isOpen}
          onClick={() => {
            setIsOpen((open) => !open);
          }}
        >
          {label}
          <ChevronDownIcon className={isOpen ? 'rotate-180' : undefined} />
        </Button>
        {hint === undefined ? null : <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {isOpen ? children : null}
    </>
  );
}

interface OpenCheckoutProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  /** On Solana and Sui the network itself says whether an address can be trusted, so without it there is none. */
  readonly isNetworkDown: boolean;
  readonly retry: Retry;
}

export function OpenCheckout({ terms, payment, isNetworkDown, retry }: OpenCheckoutProps) {
  const language = useLanguage();
  const { status: statusText, wallet: walletText, warnings: warningText } = language.text;
  const { coin, display } = terms;
  const { amount: asked } = terms.decoded.terms;
  const wallets = useBrowserWallets(terms);
  const { payment: live, highestBalance } = useLivePayment(payment);
  const progress = progressOf({ asked, payment: live, highestBalance });
  const { status, received, missing, due, controls } = progress;
  const receivedAtOpen = useFirstKnown(payment === undefined ? undefined : received);
  const [sent, setSent] = useState<SentTransfer & { readonly receivedBefore: bigint }>();
  const [isRevealed, setIsRevealed] = useState(false);

  // Money of other payers is no news to somebody who opens an address that takes many payments.
  const hasOnlyOldArrivals = status === 'arrivals' && received === receivedAtOpen;
  const isWaiting = status === 'waiting' || hasOnlyOldArrivals;
  const isOnItsWay = sent?.receivedBefore === received;
  const answers: StatusAnswers =
    payment === undefined
      ? { happened: statusText.checking, next: statusText.checkingNext }
      : describeStatus(isWaiting ? { ...progress, status: 'waiting' } : progress, live, payment, language);
  useStatusNews(payment === undefined ? undefined : `${status} ${String(received)}`, answers);
  usePageTitle(isWaiting ? describeRequest(due, coin, display.networkName, language) : answers.happened);

  const isUnchecked = payment?.crossCheck.kind === 'unchecked' && !isRevealed;
  const address = useFocusAfterAlert(isNetworkDown || isUnchecked);
  const reveal = (): void => {
    setIsRevealed(true);
  };
  const gate = isNetworkDown ? (
    <NetworkDown caip2={display.caip2} networkName={display.networkName} retry={retry}>
      {warningText.networkDownNext}
    </NetworkDown>
  ) : isUnchecked ? (
    <UncheckedAddress payment={payment} gate={{ retry, onReveal: reveal }} />
  ) : undefined;

  const payCard = (
    <PayCard
      terms={terms}
      payment={payment}
      gate={gate}
      addressRef={address}
      wallets={wallets}
      onSent={(transfer) => {
        setSent({ ...transfer, receivedBefore: received });
      }}
      due={due}
      isRemainder={missing > 0n && received > 0n}
      isReusable={asked === undefined || (live !== null && live.kind !== 'single')}
      isPageHeading={isWaiting && !isOnItsWay}
      footer={
        isWaiting && !isOnItsWay ? (
          <StatusLine title={answers.happened} isChecking={payment === undefined} blindSpot={answers.blindSpot}>
            {answers.next}
          </StatusLine>
        ) : null
      }
    />
  );

  return (
    <div className="flex flex-col gap-4">
      {payment === undefined ? null : (
        <Warnings payment={payment} isRetired={live !== null && live.destination_retired_at !== null} retry={retry} />
      )}
      {isOnItsWay ? (
        <StatusCard
          takesFocus
          look={{ variant: 'info', Icon: SendIcon }}
          heading={walletText.sent(sent.wallet)}
          lines={[walletText.sentNext]}
        >
          <p>
            <TransactionLink caip2={display.caip2} hash={sent.hash} />
          </p>
        </StatusCard>
      ) : null}
      {payment === undefined || isOnItsWay || isWaiting ? null : (
        <PaymentStatus payment={payment} live={live} progress={progress} answers={answers} />
      )}
      {isOnItsWay ? (
        <PayAgain label={walletText.payAgain} hint={walletText.payAgainHint}>
          {payCard}
        </PayAgain>
      ) : null}
      {!isOnItsWay && controls === 'open' ? payCard : null}
      {!isOnItsWay && controls === 'folded' ? <PayAgain label={statusText.payAgain}>{payCard}</PayAgain> : null}
      {live !== null && (asked === undefined || live.kind !== 'single') ? <Arrivals transfers={live.transfers} /> : null}
      <LoadBoundary loading={null}>
        <CheckoutFooter payment={payment} hasRef={live === null || isWaiting || isOnItsWay} />
      </LoadBoundary>
    </div>
  );
}
