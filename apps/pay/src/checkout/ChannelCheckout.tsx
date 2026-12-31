import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { cn } from 'cn';
import { ArrowLeftIcon, CircleCheckIcon, InfoIcon, XIcon } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Money } from '../components/Money.tsx';
import { PaymentContextBar } from '../components/PaymentContextBar.tsx';
import { SentCard } from '../components/SentCard.tsx';
import { useLanguage } from '../language.tsx';
import { formatMoney, listedCoin, UNKNOWN_COIN } from '../money.ts';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import type { PopupBridge } from './popup-bridge.ts';
import type { SentTxState } from './sent-tx.ts';
import { sortTransfersNewestFirst, TransferActivity, transferKey } from './TransferActivity.tsx';
import type { SentTransfer } from './WalletPay.tsx';
import type { StatusAnswers } from './status-text.ts';

const EMPTY_KEYS: ReadonlySet<string> = new Set();

interface ChannelCheckoutProps {
  readonly terms: PaymentTerms;
  readonly known: VerifiedPayment | undefined;
  readonly live: Payment | null;
  readonly progress: PaymentProgress;
  readonly answers: StatusAnswers;
  readonly receivedAtOpen: bigint | undefined;
  readonly sent: SentTransfer | undefined;
  readonly sentTxState?: SentTxState | undefined;
  readonly isOnItsWay: boolean;
  readonly hasTransitioned?: boolean;
  readonly popupBridge: PopupBridge;
  readonly payCard: ReactNode;
  readonly payAgain: ReactNode;
}

export function ChannelCheckout({
  terms,
  known,
  live,
  progress,
  answers,
  receivedAtOpen,
  sent,
  sentTxState,
  isOnItsWay,
  hasTransitioned = false,
  popupBridge,
  payCard,
  payAgain,
}: ChannelCheckoutProps) {
  const language = useLanguage();
  const ui = useUiStrings();
  const {
    arrivals: arrivalText,
    channel: channelText,
    fastReturn: fastText,
    receipt: receiptText,
    wallet: walletText,
  } = language.text;
  const { coin, display } = terms;
  const { received, status } = progress;
  const [dismissedKey, setDismissedKey] = useState<string>();

  const orderedTransfers = live === null ? [] : sortTransfersNewestFirst(live.transfers);
  const initialKeysRef = useRef<ReadonlySet<string> | undefined>(undefined);
  if (live !== null && initialKeysRef.current === undefined) {
    initialKeysRef.current = new Set(orderedTransfers.map(transferKey));
  }
  const baseline = initialKeysRef.current;
  const arrivedKeys =
    baseline === undefined
      ? []
      : orderedTransfers.map(transferKey).filter((key) => !baseline.has(key));
  const newKeys = arrivedKeys.length === 0 ? EMPTY_KEYS : new Set(arrivedKeys);
  const hasNewArrival =
    (receivedAtOpen !== undefined && received > receivedAtOpen) || newKeys.size > 0;

  const hasPending = orderedTransfers.some((transfer) => transfer.status === 'detected');
  const hasBelowMin = status === 'below_minimum' || live?.exceptions.includes('below_minimum') === true;
  const latest = orderedTransfers[0];
  const latestKey = latest === undefined ? undefined : transferKey(latest);
  const latestCoin = latest === undefined ? coin : (listedCoin(latest.asset) ?? UNKNOWN_COIN);
  const latestAmount =
    latest === undefined ? undefined : formatMoney(BigInt(latest.amount), latestCoin, language);
  const latestConfirmed = latest?.status === 'confirmed';

  const allowLocalhost = live === null ? import.meta.env.DEV : import.meta.env.DEV || !live.livemode;
  const rawBack = live?.redirect_url ?? live?.cancel_url ?? null;
  const backLink = rawBack === null ? undefined : validateReturnUrl(rawBack, { allowLocalhost });
  const returnTo = hasNewArrival && live !== null && live.redirect_url !== null
    ? validateReturnUrl(live.redirect_url, { allowLocalhost })
    : undefined;

  const dotState = live === null ? 'checking' : hasPending ? 'confirming' : 'live';
  const statusLabel =
    dotState === 'checking'
      ? channelText.checking
      : dotState === 'confirming'
        ? channelText.confirming
        : channelText.watching;

  const showArrivalBanner =
    hasNewArrival && latestAmount !== undefined && latestKey !== dismissedKey;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">{channelText.badge}</Badge>
          {latestAmount !== undefined ? (
            <a
              href="#channel-activity"
              className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline underline-offset-4 sm:hidden"
            >
              {arrivalText.viewActivity(latestAmount)}
            </a>
          ) : null}
        </div>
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
        ) : backLink?.ok === true ? (
          <a href={backLink.url} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
            <ArrowLeftIcon />
            {fastText.backTo(backLink.domain.hostname)}
          </a>
        ) : null}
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

      {returnTo?.ok === true ? (
        <div>
          <a href={returnTo.url} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            {receiptText.returnTo(returnTo.domain.hostname)}
          </a>
        </div>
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
        <Card id="channel-activity">
          <CardHeader>
            <CardTitle>{arrivalText.heading}</CardTitle>
            <CardDescription>{arrivalText.keepsWorking}</CardDescription>
          </CardHeader>
          <CardContent>
            <TransferActivity
              transfers={live.transfers}
              settlements={live.settlements}
              newKeys={newKeys}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
