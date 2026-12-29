import type { StatusText } from '@zkpay/i18n';
import { isDetectedInFull, isPaid } from '@zkpay/sdk';
import { Button } from '@zkpay/ui/components/button';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { ChevronDownIcon } from 'lucide-react';
import { lazy, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { NetworkDown } from '../components/NetworkDown.tsx';
import { UncheckedAddress } from '../components/UncheckedAddress.tsx';
import { usePayEnvironment } from '../environment.ts';
import { usePageTitle, useLanguage } from '../language.tsx';
import { describeRequest } from '../money.ts';
import { progressOf } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { PAY_REGISTRY } from '../registry.ts';
import type { PayStateParams } from '../router.ts';
import { getRpcUrlsForNetwork } from '../rpc.ts';
import { LoadBoundary } from '../shell/LoadBoundary.tsx';
import type { Retry } from '../use-verification.ts';
import { useBrowserWallets } from '../wallets/browser-wallets.ts';
import { ChannelCheckout } from './ChannelCheckout.tsx';
import { OneTimeCheckout } from './OneTimeCheckout.tsx';
import { PayCard } from './PayCard.tsx';
import { createPopupBridge } from './popup-bridge.ts';
import { useSentTransaction } from './sent-tx.ts';
import { describeStatus, type StatusAnswers } from './status-text.ts';
import { StatusLine } from './StatusLine.tsx';
import { useLivePayment } from './use-live-payment.ts';
import type { SentTransfer } from './WalletPay.tsx';
import { Warnings } from './Warnings.tsx';

const CheckoutFooter = lazy(() => import('./CheckoutFooter.tsx'));
const ReceiptView = lazy(() => import('./ReceiptView.tsx'));

const EMPTY_STATE: PayStateParams = { open: [] };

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
  readonly state?: PayStateParams;
  readonly onNavigate?: ((href: string) => void) | undefined;
}

export function OpenCheckout({
  terms,
  payment,
  isNetworkDown,
  retry,
  state = EMPTY_STATE,
  onNavigate,
}: OpenCheckoutProps) {
  const language = useLanguage();
  const { status: statusText, wallet: walletText, warnings: warningText } = language.text;
  const { href, options, fetchFn } = usePayEnvironment();
  const { coin, display } = terms;
  const { amount: asked } = terms.decoded.terms;
  const [lastVerified, setLastVerified] = useState<VerifiedPayment | undefined>(payment);
  if (payment !== undefined && payment !== lastVerified) setLastVerified(payment);
  const known = payment ?? lastVerified;
  const wallets = useBrowserWallets(terms);
  const [sent, setSent] = useState<SentTransfer & { readonly receivedBefore: bigint }>();
  const [lastReceived, setLastReceived] = useState(0n);
  const [refreshNonce, setRefreshNonce] = useState(0);
  const sentPending = sent !== undefined && sent.receivedBefore === lastReceived;
  const rpcUrls = useMemo(
    () => getRpcUrlsForNetwork(display.caip2, options.rpcOverrideUrls),
    [display.caip2, options.rpcOverrideUrls],
  );
  const sentTxState = useSentTransaction({
    caip2: display.caip2,
    hash: sentPending ? sent.hash : undefined,
    rpcUrls,
    fetchFn,
    onIncluded: () => {
      setRefreshNonce((n) => n + 1);
    },
  });
  const isSending = sentPending && sentTxState.kind !== 'failed';
  const { payment: live, highestBalance } = useLivePayment(known, { isSending, refreshNonce });
  const progress = progressOf({ asked, payment: live, highestBalance });
  const { status, received, missing, due } = progress;
  if (received !== lastReceived) setLastReceived(received);
  const receivedAtOpen = useFirstKnown(known === undefined ? undefined : received);
  const [isRevealed, setIsRevealed] = useState(false);

  const popupBridge = useMemo(
    () =>
      createPopupBridge({
        mode: state.mode,
        opener: state.opener,
        livemode: live?.livemode ?? PAY_REGISTRY.getNetwork(terms.display.caip2)?.testnet !== true,
        paymentId: terms.id,
      }),
    [state.mode, state.opener, live?.livemode, terms.display.caip2, terms.id],
  );

  const sentReadyRef = useRef(false);
  const sentSeenRef = useRef(false);
  const sentPaidRef = useRef(false);
  useEffect(() => {
    if (!popupBridge.active) return;
    if (!sentReadyRef.current) {
      sentReadyRef.current = true;
      popupBridge.send('ready', live);
    }
    if (live !== null && !sentSeenRef.current && (isDetectedInFull(live) || live.status === 'seen')) {
      sentSeenRef.current = true;
      popupBridge.send('seen', live);
    }
    if (live !== null && !sentPaidRef.current && isPaid(live)) {
      sentPaidRef.current = true;
      popupBridge.send('paid', live);
    }
  }, [popupBridge, live]);

  const navigateState = (next: Partial<PayStateParams>): void => {
    const target = href(`/p/${terms.id}`, next);
    if (onNavigate !== undefined) {
      onNavigate(target);
      return;
    }
    window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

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
          isChannel && hasOnlyOldArrivals
            ? { ...progress, status: 'arrivals' }
            : isWaiting
              ? { ...progress, status: 'waiting' }
              : progress,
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

  if (state.view === 'receipt' && known !== undefined) {
    return (
      <LoadBoundary loading={null}>
        <ReceiptView
          payment={known}
          live={live}
          received={received}
          onBack={() => {
            navigateState({ ...state, view: undefined });
          }}
        />
      </LoadBoundary>
    );
  }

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
      isChannel={isChannel}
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
          sentTxState={sentTxState}
          isOnItsWay={isOnItsWay}
          popupBridge={popupBridge}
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
          sentTxState={sentTxState}
          isOnItsWay={isOnItsWay}
          popupBridge={popupBridge}
          onOpenReceipt={() => {
            navigateState({ ...state, view: 'receipt' });
          }}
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
