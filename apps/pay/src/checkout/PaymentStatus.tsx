import { formatLocalTime, validateReturnUrl } from '@zkpay/i18n';
import { isPaid, type Payment } from '@zkpay/sdk';
import { buttonVariants } from '@zkpay/ui/components/button';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Fact, FactList } from '@zkpay/ui/components/fact-list';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { Money } from '../components/Money.tsx';
import { StatusCard } from '../components/StatusCard.tsx';
import { TransactionLink } from '../components/TransactionLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { isForwarded, type PaymentProgress } from '../payment-progress.ts';
import { ProgressSteps } from './ProgressSteps.tsx';
import type { StatusAnswers } from './status-text.ts';

function stepsDone(status: string, live: Payment): number | undefined {
  if (isPaid(live)) return isForwarded(live) ? 3 : 2;
  return status === 'seen' ? 1 : undefined;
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

interface FactsProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment;
  readonly received: bigint;
  readonly isReusable: boolean;
}

function Facts({ payment, live, received, isReusable }: FactsProps) {
  const { locale, text: messages } = useLanguage();
  const { receipt: text } = messages;
  const transfers = live.transfers.filter(({ status }) => status !== 'dropped');
  const countingTransfers = transfers.filter(
    ({ status, network, asset, match }) =>
      status === 'confirmed' &&
      network === live.network &&
      asset === live.asset &&
      match !== 'wrong_asset' &&
      match !== 'wrong_network' &&
      match !== 'unknown_asset',
  );
  const paidAt = Math.max(...countingTransfers.map(({ block_time: time }) => Date.parse(time)));
  const swept = live.settlements.filter(({ kind }) => kind === 'swept');
  const transferHashes = new Set(transfers.map(({ tx_hash: hash }) => hash.toLowerCase()));
  const sameTx =
    !isReusable &&
    swept.length > 0 &&
    transferHashes.size === swept.length &&
    swept.every(({ tx_hash: hash }) => transferHashes.has(hash.toLowerCase()));
  return (
    <FactList className="border-t pt-6">
      {isPaid(live) ? (
        <>
          <Fact name={text.amount}>
            <Money amount={received} coin={payment.coin} />
          </Fact>
          <Fact name={text.network}>{payment.display.networkName}</Fact>
          {Number.isFinite(paidAt) ? (
            <Fact name={text.time}>{formatLocalTime(new Date(paidAt), locale)}</Fact>
          ) : null}
        </>
      ) : null}
      {sameTx ? (
        <Transactions name={text.paymentAndForward} transactions={swept} />
      ) : (
        <>
          {isReusable ? null : <Transactions name={text.payment} transactions={transfers} />}
          <Transactions name={text.forward} transactions={swept} />
        </>
      )}
      <Fact name={text.ref}>
        <CopyValue>{payment.paymentRef}</CopyValue>
        <span className="block text-muted-foreground">{text.refHint}</span>
      </Fact>
    </FactList>
  );
}

function NextSteps({ live }: { readonly live: Payment }) {
  const { receipt: text } = useText();
  const { href } = usePayEnvironment();
  const { id, redirect_url: returnUrl } = live;
  const back = returnUrl === null ? undefined : validateReturnUrl(returnUrl, { allowLocalhost: import.meta.env.DEV });
  const receipt = isPaid(live) ? new URL(href(`/p/${id}`), window.location.href).href : undefined;
  if (back?.ok !== true && receipt === undefined) return null;
  return (
    <div className="flex flex-col gap-2 sm:flex-row">
      {back?.ok === true ? (
        <a href={back.url} className={buttonVariants({ size: 'lg' })}>
          {text.returnTo(back.domain.hostname)}
        </a>
      ) : null}
      {receipt === undefined ? null : <CopyButton size="lg" value={receipt} label={text.copyLink} />}
    </div>
  );
}

interface PaymentStatusProps {
  readonly payment: VerifiedPayment;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly isReusable: boolean;
}

export function PaymentStatus({ payment, live, progress, answers, isReusable }: PaymentStatusProps) {
  const { status, received } = progress;
  const done = live === null ? undefined : stepsDone(status, live);
  const { happened, safe, next, blindSpot } = answers;
  return (
    <StatusCard
      look={statusLook(status)}
      heading={happened}
      lines={[safe, next, blindSpot].filter((line) => line !== undefined)}
    >
      {done === undefined ? null : <ProgressSteps done={done} />}
      {live !== null && (isPaid(live) || status === 'arrivals') ? <NextSteps live={live} /> : null}
      {live === null ? null : <Facts payment={payment} live={live} received={received} isReusable={isReusable} />}
    </StatusCard>
  );
}
