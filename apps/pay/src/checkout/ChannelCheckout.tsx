import { validateReturnUrl } from '@zkpay/i18n';
import type { Payment } from '@zkpay/sdk';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CircleCheckIcon, InfoIcon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Money } from '../components/Money.tsx';
import { SentCard } from '../components/SentCard.tsx';
import { useLanguage } from '../language.tsx';
import { formatMoney, listedCoin, UNKNOWN_COIN } from '../money.ts';
import type { PaymentProgress } from '../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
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
  readonly isOnItsWay: boolean;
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
  isOnItsWay,
  payCard,
  payAgain,
}: ChannelCheckoutProps) {
  const language = useLanguage();
  const { arrivals: arrivalText, channel: channelText, receipt: receiptText, wallet: walletText } = language.text;
  const { coin, display } = terms;
  const { received, status } = progress;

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
  const latestCoin = latest === undefined ? coin : (listedCoin(latest.asset) ?? UNKNOWN_COIN);
  const latestAmount =
    latest === undefined ? undefined : formatMoney(BigInt(latest.amount), latestCoin, language);

  const returnTo =
    hasNewArrival && live !== null && live.redirect_url !== null
      ? validateReturnUrl(live.redirect_url, { allowLocalhost: import.meta.env.DEV })
      : undefined;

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
      </div>

      <Card data-slot="channel-kpis">
        <CardContent className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-3 sm:gap-6">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">{channelText.totalReceived}</p>
            <p className="text-lg font-semibold tabular-nums">
              {known === undefined ? '-' : <Money amount={received} coin={coin} />}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">{channelText.paymentsReceived}</p>
            <p className="text-lg font-semibold tabular-nums">
              {known === undefined ? '-' : String(orderedTransfers.length)}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-medium text-muted-foreground">{channelText.statusLabel}</p>
            <p className="flex items-center gap-2 text-sm font-medium">
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full bg-success"
              />
              <span>{hasPending ? channelText.confirming : channelText.watching}</span>
            </p>
          </div>
        </CardContent>
      </Card>

      {hasNewArrival && latestAmount !== undefined ? (
        <Alert variant="success" role="status">
          <CircleCheckIcon />
          <AlertDescription>{arrivalText.liveArrival(latestAmount)}</AlertDescription>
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
            heading={walletText.sent(sent.wallet)}
            next={walletText.sentNext}
            caip2={display.caip2}
            hash={sent.hash}
          />
          {payAgain}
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
