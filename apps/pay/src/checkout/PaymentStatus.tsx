import { formatLocalTime, validateReturnUrl } from '@zkpay/i18n';
import { isDetectedInFull, isPaid, type Payment } from '@zkpay/sdk';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { CircleCheckIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Money } from '../components/Money.tsx';
import { StatusCard } from '../components/StatusCard.tsx';
import { TransactionLink } from '../components/TransactionLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { isForwarded, type PaymentProgress } from '../payment-progress.ts';
import { confirmationTimeOn, formatStopwatch } from './confirmation-time.ts';
import { PAY_REGISTRY } from '../registry.ts';
import type { PopupBridge } from './popup-bridge.ts';
import { ProgressSteps } from './ProgressSteps.tsx';
import type { StatusAnswers } from './status-text.ts';
import { sortTransfersNewestFirst, TransferActivity } from './TransferActivity.tsx';

function stepsDone(status: string, live: Payment): number | undefined {
  if (isPaid(live)) return 2;
  return status === 'seen' ? 1 : undefined;
}

function isFastReturnActive(live: Payment | null): boolean {
  return live !== null && live.return_on === 'detected' && isDetectedInFull(live) && !isPaid(live);
}

interface TransactionsProps {
  readonly name: string;
  readonly transactions: readonly { readonly network: string; readonly tx_hash: string }[];
}

function Transactions({ name, transactions }: TransactionsProps) {
  const networks = new Map(transactions.map(({ network, tx_hash: hash }) => [hash, network]));
  if (networks.size === 0) return null;
  return (
    <Fact name={name}>
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {[...networks].map(([hash, network]) => (
          <TransactionLink key={hash} caip2={network} hash={hash} />
        ))}
      </span>
    </Fact>
  );
}

interface PartialProgressBarProps {
  readonly received: bigint;
  readonly asked: bigint;
  readonly label: string;
}

function PartialProgressBar({ received, asked, label }: PartialProgressBarProps) {
  const pct = asked > 0n ? Number((received * 100n) / asked) : 0;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className="h-2 w-full overflow-hidden rounded-full bg-secondary"
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-200 ease-out"
        style={{ width: `${String(clamped)}%` }}
      />
    </div>
  );
}

function isSameTxSettlement(live: Payment): boolean {
  const swept = live.settlements.filter(({ kind }) => kind === 'swept');
  const transferHashes = new Set(live.transfers.map(({ tx_hash: hash }) => hash.toLowerCase()));
  return (
    swept.length > 0 &&
    transferHashes.size === swept.length &&
    swept.every(({ tx_hash: hash }) => transferHashes.has(hash.toLowerCase()))
  );
}

function DeliveryLine({ live }: { readonly live: Payment }) {
  const { steps: text } = useText();
  const message = isSameTxSettlement(live)
    ? text.deliverySameTx
    : isForwarded(live)
      ? text.deliveryDone
      : text.deliveryPending;
  return <p className="text-xs text-muted-foreground">{message}</p>;
}

function ElapsedWaitingMeta({
  caip2,
  networkName,
  statusLink,
}: {
  readonly caip2: string;
  readonly networkName: string;
  readonly statusLink: string;
}) {
  const { fastReturn, confirmationTimes } = useText();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1);
    }, 1_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);
  const network = PAY_REGISTRY.getNetwork(caip2);
  const time = network && confirmationTimeOn(network);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {time === undefined ? null : <span>{confirmationTimes[time](networkName)}</span>}
        <span className="tabular-nums">{fastReturn.elapsed(formatStopwatch(elapsed))}</span>
      </div>
      <CopyButton
        size="sm"
        variant="ghost"
        className="-mx-3"
        value={statusLink}
        label={fastReturn.copyStatusLink}
      />
    </div>
  );
}

interface FactsProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment;
  readonly received: bigint;
  readonly status: string;
}

function Facts({ payment, live, received, status }: FactsProps) {
  const { locale, text: messages } = useLanguage();
  const { receipt: text } = messages;
  const transfers = sortTransfersNewestFirst(live.transfers);
  const countingTransfers = transfers.filter(
    ({ status: txStatus, network, asset, match }) =>
      txStatus === 'confirmed' &&
      network === live.network &&
      asset === live.asset &&
      match !== 'wrong_asset' &&
      match !== 'wrong_network' &&
      match !== 'unknown_asset',
  );
  const paidAt = Math.max(...countingTransfers.map(({ block_time: time }) => Date.parse(time)));
  const swept = live.settlements.filter(({ kind }) => kind === 'swept');
  const sameTx = isSameTxSettlement(live);
  const asked = payment.decoded.terms.amount;
  const isOverpaid = status === 'overpaid' && asked !== undefined && received > asked;
  const hasMultipleTransfers = transfers.length >= 2;
  const showActivity = hasMultipleTransfers || status === 'partial' || status === 'below_minimum';

  return (
    <div className="flex flex-col gap-5 border-t pt-6">
      {showActivity && transfers.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium text-muted-foreground">
            {hasMultipleTransfers ? text.payments : text.payment}
          </h2>
          <TransferActivity transfers={live.transfers} settlements={live.settlements} />
        </section>
      ) : null}
      <FactList>
        {isOverpaid ? (
          <>
            <Fact name={text.requested}>
              <Money amount={asked} coin={payment.coin} />
            </Fact>
            <Fact name={text.totalReceived}>
              <Money amount={received} coin={payment.coin} />
            </Fact>
            <Fact name={text.extraSent}>
              <Money amount={received - asked} coin={payment.coin} />
            </Fact>
          </>
        ) : isPaid(live) ? (
          <Fact name={text.amount}>
            <Money amount={received} coin={payment.coin} />
          </Fact>
        ) : null}
        {isPaid(live) ? (
          <>
            <Fact name={text.network}>{payment.display.networkName}</Fact>
            {Number.isFinite(paidAt) ? (
              <Fact name={text.time}>{formatLocalTime(new Date(paidAt), locale)}</Fact>
            ) : null}
          </>
        ) : null}
        {showActivity ? (
          sameTx ? null : <Transactions name={text.forward} transactions={swept} />
        ) : sameTx ? (
          <Transactions name={text.paymentAndForward} transactions={swept} />
        ) : (
          <>
            <Transactions name={text.payment} transactions={transfers} />
            <Transactions name={text.forward} transactions={swept} />
          </>
        )}
        <Fact name={text.ref}>
          <CopyValue>{payment.paymentRef}</CopyValue>
          <span className="block text-muted-foreground">{text.refHint}</span>
        </Fact>
      </FactList>
    </div>
  );
}

interface NextStepsProps {
  readonly live: Payment;
  readonly fastReturn: boolean;
  readonly popupBridge?: PopupBridge | undefined;
  readonly onOpenReceipt?: (() => void) | undefined;
  readonly autoPaused: boolean;
  readonly onPauseAuto: () => void;
}

function NextSteps({
  live,
  fastReturn,
  popupBridge,
  onOpenReceipt,
  autoPaused,
  onPauseAuto,
}: NextStepsProps) {
  const { receipt: text, fastReturn: fastText } = useText();
  const { href } = usePayEnvironment();
  const { id, redirect_url: returnUrl, livemode, auto_redirect_seconds: autoSeconds } = live;
  const allowLocalhost = import.meta.env.DEV || !livemode;
  const checkedBack = returnUrl === null ? undefined : validateReturnUrl(returnUrl, { allowLocalhost });
  const returnBack = checkedBack?.ok === true ? checkedBack : undefined;
  const returnTargetUrl = returnBack?.url ?? '';
  const isPopup = popupBridge?.active === true;
  const canAutoRedirect = !isPopup && returnBack !== undefined && autoSeconds > 0 && !autoPaused;
  const canAutoClose = isPopup && autoSeconds > 0 && !autoPaused;
  const shouldCountdown = canAutoRedirect || canAutoClose;
  const [secondsLeft, setSecondsLeft] = useState(shouldCountdown ? autoSeconds : 0);

  useEffect(() => {
    if (!shouldCountdown) {
      setSecondsLeft(0);
      return;
    }
    if (canAutoRedirect && returnTargetUrl === '') {
      setSecondsLeft(0);
      return;
    }
    setSecondsLeft(autoSeconds);
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (isPopup) {
            popupBridge.send('done', live);
            window.close();
          } else {
            window.location.assign(returnTargetUrl);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1_000);
    return () => {
      window.clearInterval(timer);
    };
  }, [shouldCountdown, canAutoRedirect, isPopup, popupBridge, live, autoSeconds, returnTargetUrl]);

  const receiptUrl = isPaid(live) || fastReturn ? new URL(href(`/p/${id}`), window.location.href).href : undefined;
  const hasActions = isPopup || returnBack !== undefined || onOpenReceipt !== undefined || receiptUrl !== undefined;
  if (!hasActions) return null;

  return (
    <div className="flex flex-col gap-3">
      {shouldCountdown && secondsLeft > 0 ? (
        <p className="text-sm font-medium text-foreground tabular-nums" role="status">
          {fastText.returningIn(
            isPopup ? (popupBridge.host ?? 'merchant') : (returnBack?.domain.hostname ?? 'merchant'),
            secondsLeft,
          )}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2 max-sm:*:w-full">
        {isPopup ? (
          <>
            <Button
              size="lg"
              onClick={() => {
                popupBridge.send('done', live);
                window.close();
              }}
            >
              {fastText.doneReturn(popupBridge.host ?? 'merchant')}
            </Button>
            {canAutoClose || fastReturn ? (
              <Button variant="outline" size="lg" onClick={onPauseAuto}>
                {fastText.stayForReceipt}
              </Button>
            ) : null}
          </>
        ) : returnBack !== undefined ? (
          <>
            <a href={returnBack.url} className={buttonVariants({ size: 'lg' })}>
              {canAutoRedirect ? fastText.returnNow : text.returnTo(returnBack.domain.hostname)}
            </a>
            {canAutoRedirect ? (
              <Button variant="outline" size="lg" onClick={onPauseAuto}>
                {fastText.stayForReceipt}
              </Button>
            ) : null}
          </>
        ) : null}
        {onOpenReceipt !== undefined && isPaid(live) ? (
          <Button variant="outline" size="lg" onClick={onOpenReceipt}>
            {text.viewReceipt}
          </Button>
        ) : null}
        {receiptUrl === undefined ? null : (
          <CopyButton
            size="lg"
            value={receiptUrl}
            label={fastReturn && !isPaid(live) ? fastText.copyStatusLink : text.copyLink}
          />
        )}
      </div>
    </div>
  );
}

interface PaymentStatusProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly header?: ReactNode;
  readonly grounded?: boolean | undefined;
  readonly animate?: boolean | undefined;
  readonly popupBridge?: PopupBridge | undefined;
  readonly onOpenReceipt?: (() => void) | undefined;
  readonly autoPaused?: boolean | undefined;
  readonly onPauseAuto?: (() => void) | undefined;
}

export function PaymentStatus({
  payment,
  live,
  progress,
  answers,
  header,
  grounded = false,
  animate = false,
  popupBridge,
  onOpenReceipt,
  autoPaused: controlledAutoPaused,
  onPauseAuto,
}: PaymentStatusProps) {
  const { fastReturn: fastText } = useText();
  const { href } = usePayEnvironment();
  const [localAutoPaused, setLocalAutoPaused] = useState(false);
  const autoPaused = controlledAutoPaused ?? localAutoPaused;
  const pauseAuto = (): void => {
    if (onPauseAuto !== undefined) {
      onPauseAuto();
    } else {
      setLocalAutoPaused(true);
    }
  };
  const { status, received } = progress;
  const asked = payment.decoded.terms.amount;
  const done = live === null ? undefined : stepsDone(status, live);
  const fastReturn = isFastReturnActive(live);
  const allowLocalhost = live === null ? import.meta.env.DEV : import.meta.env.DEV || !live.livemode;
  const returnCheck =
    live?.redirect_url == null ? undefined : validateReturnUrl(live.redirect_url, { allowLocalhost });
  const returnHost = popupBridge?.active ? popupBridge.host : returnCheck?.ok ? returnCheck.domain.hostname : undefined;

  const heading = fastReturn ? fastText.heading : answers.happened;
  const lines = fastReturn
    ? [
        popupBridge?.active
          ? fastText.subtextPopup(payment.display.networkName)
          : returnHost !== undefined
            ? fastText.subtext(payment.display.networkName, returnHost)
            : answers.next,
      ]
    : [answers.safe, answers.next, answers.blindSpot].filter((line) => line !== undefined);
  const look = fastReturn ? { variant: 'success' as const, Icon: CircleCheckIcon } : statusLook(status);
  const showProgressBar = asked !== undefined && (status === 'partial' || status === 'below_minimum');
  const statusLink = new URL(href(`/p/${payment.id}`), window.location.href).href;

  return (
    <StatusCard
      look={look}
      heading={heading}
      lines={lines}
      header={header}
      grounded={grounded}
      animate={animate}
      contentKey={fastReturn ? 'fast-return' : status}
    >
      {showProgressBar ? <PartialProgressBar received={received} asked={asked} label={heading} /> : null}
      {done === undefined ? null : (
        <div className="flex flex-col gap-2">
          <ProgressSteps done={done} />
          {live !== null && isPaid(live) ? <DeliveryLine live={live} /> : null}
        </div>
      )}
      {live !== null && status === 'seen' && !fastReturn ? (
        <ElapsedWaitingMeta
          caip2={payment.display.caip2}
          networkName={payment.display.networkName}
          statusLink={statusLink}
        />
      ) : null}
      {live !== null && (isPaid(live) || fastReturn || status === 'arrivals') ? (
        <NextSteps
          live={live}
          fastReturn={fastReturn}
          popupBridge={popupBridge}
          onOpenReceipt={onOpenReceipt}
          autoPaused={autoPaused}
          onPauseAuto={pauseAuto}
        />
      ) : null}
      {live === null ? null : <Facts payment={payment} live={live} received={received} status={status} />}
    </StatusCard>
  );
}
