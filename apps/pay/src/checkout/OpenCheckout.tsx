import type { StatusText } from '@zkpay/i18n';
import { isPaid } from '@zkpay/sdk';
import { Button } from '@zkpay/ui/components/button';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { cn } from 'cn';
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
import { isFastReturn } from './fast-return.ts';
import { createPopupBridge } from './popup-bridge.ts';
import { useSentTransaction, type SentPayment } from './sent-tx.ts';
import { moneyStageOf, shopExitOf } from './shop-exit.ts';
import { ShopBar } from './ShopExitButton.tsx';
import { describeStatus, type StatusAnswers } from './status-text.ts';
import { StatusLine } from './StatusLine.tsx';
import { useArrivals } from './use-arrivals.ts';
import { useAutoReturn } from './use-auto-return.ts';
import { useLivePayment } from './use-live-payment.ts';
import { usePopupReports } from './use-popup-reports.ts';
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
          <ChevronDownIcon className={cn('transition-transform duration-200 ease-out', isOpen && 'rotate-180')} />
        </Button>
        {hint === undefined ? null : <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      {isOpen ? <div className="motion-safe:animate-stage-enter">{children}</div> : null}
    </>
  );
}

interface OpenCheckoutProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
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
  const [sent, setSent] = useState<SentPayment>();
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

  usePopupReports(popupBridge, live);

  const navigateState = (next: Partial<PayStateParams>): void => {
    const target = href(`/p/${terms.id}`, next);
    if (onNavigate !== undefined) {
      onNavigate(target);
      return;
    }
    window.history.pushState(null, '', target);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const isWaiting = status === 'waiting';
  const isOnItsWay = sent?.receivedBefore === received;
  const isChannel = asked === undefined || (live !== null && live.kind === 'per_customer');
  const isAskingToPay = (isChannel || isWaiting) && !isOnItsWay;

  const arrivals = useArrivals(live, received, receivedAtOpen);
  const isDone = isChannel ? arrivals.hasNew : live !== null && (isPaid(live) || isFastReturn(live));
  const stage = moneyStageOf({
    isDone,
    isSending,
    isInFull: !isChannel && received > 0n && missing === 0n,
    isUntouched: isWaiting || isChannel,
  });
  const exit = shopExitOf({ stage, isChannel, live, popupBridge });
  const wasDoneAtOpen = useFirstKnown(live === null ? undefined : isDone);
  const isReceipt = state.view === 'receipt';
  const autoReturn = useAutoReturn({
    exit,
    seconds: isChannel || isReceipt ? 0 : (live?.auto_redirect_seconds ?? 0),
    wasDoneAtOpen,
  });
  const stageKey =
    isReceipt
      ? 'receipt'
      : isOnItsWay
        ? `sent:${sentTxState.kind}`
        : known === undefined
          ? 'checking'
          : isChannel
            ? 'channel'
            : isWaiting
              ? 'waiting'
              : status;
  const [firstSettledStage, setFirstSettledStage] = useState<string | undefined>(
    stageKey === 'checking' ? undefined : stageKey,
  );
  if (firstSettledStage === undefined && stageKey !== 'checking') {
    setFirstSettledStage(stageKey);
  }
  const [hasTransitioned, setHasTransitioned] = useState(false);
  if (!hasTransitioned && firstSettledStage !== undefined && stageKey !== firstSettledStage) {
    setHasTransitioned(true);
  }
  const answers: StatusAnswers =
    known === undefined
      ? { happened: statusText.checking, next: statusText.checkingNext }
      : describeStatus(progress, live, known, language);
  useStatusNews(known === undefined ? undefined : `${status} ${String(received)}`, answers);
  usePageTitle(isWaiting || isChannel ? describeRequest(due, coin, display.networkName, language) : answers.happened);

  const isUnchecked = payment?.crossCheck.kind === 'unchecked' && !isRevealed;
  const address = useFocusAfterAlert(isNetworkDown || isUnchecked);
  const reveal = (): void => {
    setIsRevealed(true);
  };

  if (isReceipt && known !== undefined) {
    return (
      <LoadBoundary loading={null}>
        <div className={hasTransitioned ? 'motion-safe:animate-stage-enter' : undefined}>
          <ReceiptView
            payment={known}
            live={live}
            received={received}
            onBack={() => {
              navigateState({ ...state, view: undefined });
            }}
          />
        </div>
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

  const shopBar = isChannel || exit === undefined || exit.isDone ? undefined : <ShopBar exit={exit} />;

  const payCard = (
    <PayCard
      terms={terms}
      payment={payment}
      gate={gate}
      addressRef={address}
      wallets={wallets}
      isContractBusy={sentTxState.kind === 'failed' && sentTxState.isContractBusy}
      onSent={(transfer) => {
        setSent((last) => ({ ...transfer, receivedBefore: received, nth: (last?.nth ?? 0) + 1 }));
      }}
      due={due}
      isRemainder={missing > 0n && received > 0n}
      isChannel={isChannel}
      isPageHeading={isAskingToPay}
      header={isAskingToPay ? shopBar : undefined}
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
      key={`pay-again-${String(sent?.nth ?? 0)}`}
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
          arrivals={arrivals}
          exit={exit}
          sent={sent}
          sentTxState={sentTxState}
          isOnItsWay={isOnItsWay}
          hasTransitioned={hasTransitioned}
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
          hasTransitioned={hasTransitioned}
          exit={exit}
          shopBar={shopBar}
          autoReturn={autoReturn}
          onOpenReceipt={() => {
            autoReturn.stay();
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
