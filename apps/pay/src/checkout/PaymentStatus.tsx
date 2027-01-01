import { formatLocalTime, type Messages } from '@zkpay/i18n';
import { isPaid, type Payment } from '@zkpay/sdk';
import { Button } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { CircleCheckIcon } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Money } from '../components/Money.tsx';
import { StatusCard } from '../components/StatusCard.tsx';
import { Transactions } from '../components/Transactions.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { isForwarded, type PaymentProgress } from '../payment-progress.ts';
import { confirmationTimeOn, formatStopwatch } from './confirmation-time.ts';
import { PAY_REGISTRY } from '../registry.ts';
import { isDoneForPayer, isFastReturn } from './fast-return.ts';
import { ProgressSteps } from './ProgressSteps.tsx';
import type { ShopExit } from './shop-exit.ts';
import { ShopExitButton } from './ShopExitButton.tsx';
import type { StatusAnswers } from './status-text.ts';
import { sortTransfersNewestFirst, TransferActivity } from './TransferActivity.tsx';
import type { AutoReturn } from './use-auto-return.ts';

function stepsDone(status: string, live: Payment): number | undefined {
  if (isPaid(live)) return 2;
  return status === 'seen' ? 1 : undefined;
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
      match !== 'wrong_network',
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
  readonly exit: ShopExit | undefined;
  readonly autoReturn: AutoReturn;
  readonly onOpenReceipt: () => void;
}

function NextSteps({ live, exit, autoReturn: { secondsLeft, stay }, onOpenReceipt }: NextStepsProps) {
  const { receipt: text, fastReturn: fastText } = useText();
  const { href } = usePayEnvironment();
  const receiptUrl = new URL(href(`/p/${live.id}`), window.location.href).href;

  return (
    <div className="flex flex-col gap-3">
      {exit === undefined || secondsLeft === undefined ? null : (
        <p className="text-sm font-medium text-foreground tabular-nums" role="status">
          {fastText.returningIn(exit.host, secondsLeft)}
        </p>
      )}
      <div className="flex flex-wrap gap-2 max-sm:*:w-full">
        {exit === undefined ? null : <ShopExitButton exit={exit} look={{ size: 'lg' }} />}
        {secondsLeft === undefined ? null : (
          <Button variant="outline" size="lg" onClick={stay}>
            {fastText.stayForReceipt}
          </Button>
        )}
        {isPaid(live) ? (
          <Button variant="outline" size="lg" onClick={onOpenReceipt}>
            {text.viewReceipt}
          </Button>
        ) : null}
        <CopyButton size="lg" value={receiptUrl} label={isPaid(live) ? text.copyLink : fastText.copyStatusLink} />
      </div>
    </div>
  );
}

function fastReturnNext(
  text: Messages['pay']['fastReturn'],
  networkName: string,
  exit: ShopExit | undefined,
): string | undefined {
  if (exit === undefined) return undefined;
  return exit.url === undefined ? text.subtextPopup(networkName) : text.subtext(networkName, exit.host);
}

interface PaymentStatusProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly header?: ReactNode;
  readonly grounded?: boolean | undefined;
  readonly animate?: boolean | undefined;
  readonly exit: ShopExit | undefined;
  readonly autoReturn: AutoReturn;
  readonly onOpenReceipt: () => void;
}

export function PaymentStatus({
  payment,
  live,
  progress,
  answers,
  header,
  grounded = false,
  animate = false,
  exit,
  autoReturn,
  onOpenReceipt,
}: PaymentStatusProps) {
  const { fastReturn: fastText } = useText();
  const { href } = usePayEnvironment();
  const { status, received } = progress;
  const asked = payment.decoded.terms.amount;
  const done = live === null ? undefined : stepsDone(status, live);
  const fastReturn = live !== null && isFastReturn(live);
  const heading = fastReturn ? fastText.heading : answers.happened;
  const { networkName } = payment.display;
  const lines = fastReturn
    ? [fastReturnNext(fastText, networkName, exit) ?? answers.next]
    : [answers.safe, answers.next, answers.blindSpot].filter((line) => line !== undefined);
  const look = fastReturn ? { variant: 'success' as const, Icon: CircleCheckIcon } : statusLook(status);
  const showProgressBar = asked !== undefined && (status === 'partial' || status === 'below_minimum');
  const statusLink = new URL(href(`/p/${payment.id}`), window.location.href).href;
  const [receivedAtFirst] = useState(received);
  const isNews = animate || received !== receivedAtFirst;

  return (
    <StatusCard
      look={look}
      heading={heading}
      lines={lines}
      header={header}
      grounded={grounded}
      animate={animate}
      contentKey={fastReturn ? 'fast-return' : status}
      news={isNews ? String(received) : undefined}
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
          networkName={networkName}
          statusLink={statusLink}
        />
      ) : null}
      {live !== null && isDoneForPayer(live) ? (
        <NextSteps
          live={live}
          exit={exit}
          autoReturn={autoReturn}
          onOpenReceipt={onOpenReceipt}
        />
      ) : null}
      {live === null ? null : <Facts payment={payment} live={live} received={received} status={status} />}
    </StatusCard>
  );
}
