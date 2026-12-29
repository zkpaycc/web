import type { StatusText } from '@zkpay/i18n';
import { Button } from '@zkpay/ui/components/button';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { ChevronDownIcon } from 'lucide-react';
import { lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { NetworkDown } from '../components/NetworkDown.tsx';
import { UncheckedAddress } from '../components/UncheckedAddress.tsx';
import { usePageTitle, useLanguage } from '../language.tsx';
import { describeRequest } from '../money.ts';
import { progressOf } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { LoadBoundary } from '../shell/LoadBoundary.tsx';
import type { Retry } from '../use-verification.ts';
import { useBrowserWallets } from '../wallets/browser-wallets.ts';
import { ChannelCheckout } from './ChannelCheckout.tsx';
import { OneTimeCheckout } from './OneTimeCheckout.tsx';
import { PayCard } from './PayCard.tsx';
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
  const [lastVerified, setLastVerified] = useState<VerifiedPayment | undefined>(payment);
  if (payment !== undefined && payment !== lastVerified) setLastVerified(payment);
  const known = payment ?? lastVerified;
  const wallets = useBrowserWallets(terms);
  const { payment: live, highestBalance } = useLivePayment(known);
  const progress = progressOf({ asked, payment: live, highestBalance });
  const { status, received, missing, due } = progress;
  const receivedAtOpen = useFirstKnown(known === undefined ? undefined : received);
  const [sent, setSent] = useState<SentTransfer & { readonly receivedBefore: bigint }>();
  const [isRevealed, setIsRevealed] = useState(false);

  // Money of other payers is no news to somebody who opens an address that takes many payments.
  const hasOnlyOldArrivals = status === 'arrivals' && received === receivedAtOpen;
  const isWaiting = status === 'waiting' || hasOnlyOldArrivals;
  const isOnItsWay = sent?.receivedBefore === received;
  const isChannel = asked === undefined || (live !== null && live.kind === 'per_customer');
  const isAskingToPay = (isChannel || isWaiting) && !isOnItsWay;
  const answers: StatusAnswers =
    known === undefined
      ? { happened: statusText.checking, next: statusText.checkingNext }
      : describeStatus(
          isChannel && hasOnlyOldArrivals ? { ...progress, status: 'arrivals' } : isWaiting ? { ...progress, status: 'waiting' } : progress,
          live,
          known,
          language,
        );
  useStatusNews(known === undefined ? undefined : `${status} ${String(received)}`, answers);
  usePageTitle(isWaiting || isChannel ? describeRequest(due, coin, display.networkName, language) : answers.happened);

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
      isReusable={isChannel}
      isPageHeading={isAskingToPay}
      footer={
        isAskingToPay && !isChannel ? (
          <StatusLine title={answers.happened} isChecking={payment === undefined} blindSpot={answers.blindSpot}>
            {answers.next}
          </StatusLine>
        ) : null
      }
    />
  );

  const payAgain = (
    <PayAgain
      label={isOnItsWay ? walletText.payAgain : statusText.payAgain}
      {...(isOnItsWay ? { hint: walletText.payAgainHint } : {})}
    >
      {payCard}
    </PayAgain>
  );

  return (
    <div className="flex flex-col gap-4">
      <Warnings
        terms={terms}
        payment={known}
        isRetired={live !== null && live.destination_retired_at !== null}
        retry={retry}
      />
      {isChannel ? (
        <ChannelCheckout
          terms={terms}
          known={known}
          live={live}
          progress={progress}
          answers={answers}
          receivedAtOpen={receivedAtOpen}
          sent={sent}
          isOnItsWay={isOnItsWay}
          payCard={payCard}
          payAgain={payAgain}
        />
      ) : (
        <OneTimeCheckout
          terms={terms}
          known={known}
          live={live}
          progress={progress}
          answers={answers}
          isWaiting={isWaiting}
          sent={sent}
          isOnItsWay={isOnItsWay}
          payCard={payCard}
          payAgain={payAgain}
        />
      )}
      <LoadBoundary loading={null}>
        <CheckoutFooter payment={known} hasRef={live === null || isWaiting || isOnItsWay || isChannel} />
      </LoadBoundary>
    </div>
  );
}
