import type { Payment } from '@zkpay/sdk';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { jumpTo } from '@zkpay/ui/lib/jump-to';
import { cn } from 'cn';
import { CircleCheckIcon, InfoIcon, XIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Money } from '../components/Money.tsx';
import { PaymentContextBar } from '../components/PaymentContextBar.tsx';
import { SentCard } from '../components/SentCard.tsx';
import { useLanguage } from '../language.tsx';
import { formatMoney, listedCoin, UNKNOWN_COIN } from '../money.ts';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import type { SentPayment, SentTxState } from './sent-tx.ts';
import type { ShopExit } from './shop-exit.ts';
import { ShopExitButton } from './ShopExitButton.tsx';
import type { StatusAnswers } from './status-text.ts';
import { TransferActivity, transferKey } from './TransferActivity.tsx';
import type { Arrivals } from './use-arrivals.ts';

const ACTIVITY_ID = 'channel-activity';

interface ChannelCheckoutProps {
  readonly terms: PaymentTerms;
  readonly known: VerifiedPayment | undefined;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly arrivals: Arrivals;
  readonly exit: ShopExit | undefined;
  readonly sent: SentPayment | undefined;
  readonly sentTxState?: SentTxState | undefined;
  readonly isOnItsWay: boolean;
  readonly hasTransitioned?: boolean;
  readonly payCard: ReactNode;
  readonly payAgain: ReactNode;
}

export function ChannelCheckout({
  terms,
  known,
  live,
  progress,
  answers,
  arrivals: { newestFirst: orderedTransfers, keysSinceOpen, hasNew },
  exit,
  sent,
  sentTxState,
  isOnItsWay,
  hasTransitioned = false,
  payCard,
  payAgain,
}: ChannelCheckoutProps) {
  const language = useLanguage();
  const ui = useUiStrings();
  const {
    arrivals: arrivalText,
    channel: channelText,
    wallet: walletText,
  } = language.text;
  const { coin, display } = terms;
  const { received } = progress;
  const [dismissedKey, setDismissedKey] = useState<string>();

  const hasPending = orderedTransfers.some((transfer) => transfer.status === 'detected');
  const hasBelowMin = live?.exceptions.includes('below_minimum') === true;
  const latest = orderedTransfers[0];
  const latestKey = latest === undefined ? undefined : transferKey(latest);
  const latestCoin = latest === undefined ? coin : (listedCoin(latest.asset) ?? UNKNOWN_COIN);
  const latestAmount =
    latest === undefined ? undefined : formatMoney(BigInt(latest.amount), latestCoin, language);
  const latestConfirmed = latest?.status === 'confirmed';

  const dotState = live === null ? 'checking' : hasPending ? 'confirming' : 'live';
  const statusLabel =
    dotState === 'checking'
      ? channelText.checking
      : dotState === 'confirming'
        ? channelText.confirming
        : channelText.watching;

  const showArrivalBanner =
    hasNew && latestAmount !== undefined && latestKey !== dismissedKey;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 sm:min-h-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{channelText.badge}</Badge>
          {latestAmount !== undefined ? (
            <a
              href={`#${ACTIVITY_ID}`}
              onClick={(event) => {
                jumpTo(ACTIVITY_ID, event);
              }}
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 sm:hidden"
            >
              {arrivalText.viewActivity(latestAmount)}
            </a>
          ) : null}
        </div>
        {exit === undefined ? null : (
          <ShopExitButton exit={exit} look={exit.isDone ? { variant: 'outline' } : { variant: 'ghost', size: 'sm' }} />
        )}
      </div>

      <div className="@container">
        <div
          data-slot="channel-kpis"
          className="grid grid-cols-1 divide-y rounded-2xl border bg-card shadow-surface @2xs:grid-cols-3 @2xs:divide-x @2xs:divide-y-0"
        >
          <div className="flex min-w-0 flex-col gap-0.5 px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {channelText.totalReceived}
            </p>
            <p className="text-sm font-semibold tabular-nums sm:text-lg">
              {known === undefined ? '-' : <Money amount={received} coin={coin} />}
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {channelText.paymentsReceived}
            </p>
            <p className="text-sm font-semibold tabular-nums sm:text-lg">
              {known === undefined ? '-' : String(orderedTransfers.length)}
            </p>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 px-4 py-3.5 sm:px-5 sm:py-4">
            <p className="text-xs font-medium text-muted-foreground">
              {channelText.statusLabel}
            </p>
            <p className="flex items-center gap-2 text-sm font-semibold sm:text-lg">
              <span
                aria-hidden="true"
                className={cn(
                  'inline-block size-2 shrink-0 rounded-full',
                  dotState === 'checking' && 'bg-muted-foreground',
                  dotState === 'confirming' && 'bg-warning motion-safe:animate-pulse',
                  dotState === 'live' && 'bg-success',
                )}
              />
              <span>{statusLabel}</span>
            </p>
          </div>
        </div>
      </div>

      {showArrivalBanner ? (
        <Alert
          variant="success"
          role="status"
          className="flex items-start justify-between gap-2 motion-safe:animate-stage-enter"
        >
          <div className="flex items-start gap-2">
            <CircleCheckIcon className="mt-0.5 size-4 shrink-0" />
            <AlertDescription>
              {latestConfirmed
                ? arrivalText.liveArrivalConfirmed(latestAmount)
                : arrivalText.liveArrival(latestAmount)}
            </AlertDescription>
          </div>
          <button
            type="button"
            aria-label={ui.close}
            className="shrink-0 rounded-sm p-1 text-current opacity-70 transition-opacity duration-150 ease-out hover:opacity-100"
            onClick={() => {
              setDismissedKey(latestKey);
            }}
          >
            <XIcon className="size-4" />
          </button>
        </Alert>
      ) : null}

      {hasBelowMin ? (
        <Alert variant="warning">
          <InfoIcon />
          <AlertDescription>{answers.safe ?? answers.happened}</AlertDescription>
        </Alert>
      ) : null}

      {isOnItsWay && sent !== undefined ? (
        <>
          <SentCard
            key={sent.nth}
            header={<PaymentContextBar terms={terms} />}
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
      ) : (
        payCard
      )}

      {live !== null && orderedTransfers.length > 0 ? (
        <Card id={ACTIVITY_ID}>
          <CardHeader>
            <CardTitle>{arrivalText.heading}</CardTitle>
            <CardDescription>{arrivalText.keepsWorking}</CardDescription>
          </CardHeader>
          <CardContent>
            <TransferActivity
              transfers={live.transfers}
              settlements={live.settlements}
              newKeys={keysSinceOpen}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
