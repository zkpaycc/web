import { Badge } from '@zkpay/ui/components/badge';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { formatLocalTime } from '@zkpay/i18n';
import { useEffect, useState } from 'react';
import { useLanguage } from '../language.tsx';
import { coinName, describeAmount, formatAmount, isUnlisted } from '../money.ts';
import type { PaymentTerms } from '../pipeline.ts';
import { readPriceHold } from '../price-hold.ts';
import { MainAmount } from './MainAmount.tsx';

const MAX_TIMEOUT_MS = 2_147_483_647;

function PriceHold({ seconds }: { readonly seconds: bigint }) {
  const { locale, text } = useLanguage();
  const [now, setNow] = useState(() => Date.now());
  const { until, hasEnded } = readPriceHold(seconds, now);

  useEffect(() => {
    if (hasEnded || until === undefined) return undefined;
    const wait = Math.max(1, until.getTime() - now + 1);
    const delay = Math.min(wait, MAX_TIMEOUT_MS);
    const timer = setTimeout(() => {
      setNow(Date.now());
    }, delay);
    return () => {
      clearTimeout(timer);
    };
  }, [hasEnded, until, now]);

  if (hasEnded) return <p className="text-sm text-pretty text-warning">{text.amount.holdEnded}</p>;
  if (until === undefined) return null;
  return <p className="text-sm text-muted-foreground">{text.amount.heldUntil(formatLocalTime(until, locale))}</p>;
}

function NetworkPill({ display, coin }: Pick<PaymentTerms, 'display' | 'coin'>) {
  const language = useLanguage();
  const { testnet } = useUiStrings();
  return (
    <p className="flex flex-wrap items-center gap-2.5">
      <span className="inline-flex min-w-0 items-center gap-2.5 text-sm font-medium text-foreground">
        <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
          {isUnlisted(coin) ? null : <AssetMark symbol={coin.symbol} className="size-5" />}
          <ChainMark network={display.networkName} className="size-5" />
        </span>
        {language.text.amount.only(coinName(coin, language), display.networkName)}
      </span>
      {display.testnet ? <Badge variant="warning">{testnet}</Badge> : null}
    </p>
  );
}

interface AmountToPayProps {
  readonly terms: PaymentTerms;
  readonly due: bigint | undefined;
  readonly isRemainder: boolean;
  readonly isPageHeading: boolean;
}

export function AmountToPay({ terms, due, isRemainder, isPageHeading }: AmountToPayProps) {
  const language = useLanguage();
  const { amount: text } = language.text;
  const { display, coin, decoded } = terms;
  const { quoteExpiry } = decoded.terms;
  const Heading = isPageHeading ? 'h1' : 'h2';
  const amount = due === undefined ? undefined : formatAmount(due, coin, language);
  const leadWithAmount = isRemainder ? text.leftToPay : text.send;

  return (
    <div className="@container flex w-full flex-col gap-4">
      <NetworkPill display={display} coin={coin} />
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <Heading className="min-w-0">
          <span className="block text-sm font-medium text-muted-foreground">
            {due === undefined ? text.sendAnyAmountOf : leadWithAmount}
          </span>{' '}
          <MainAmount>{describeAmount(due, coin, language)}</MainAmount>
        </Heading>
        {amount === undefined ? null : <CopyButton size="sm" value={amount.copyValue} label={text.copy} />}
      </div>
      {amount?.differsFromCopy === true ? (
        <p className="text-sm text-muted-foreground">
          {text.exact} <CopyValue>{amount.copyValue}</CopyValue>
        </p>
      ) : null}
      {isUnlisted(coin) && display.contractAddress !== undefined ? (
        <div className="flex flex-col gap-1 text-sm text-pretty">
          <p className="text-warning">{text.unlistedToken}</p>
          <p className="text-muted-foreground">
            {text.tokenAddress} <CopyValue long className="text-foreground">{display.contractAddress}</CopyValue>
          </p>
        </div>
      ) : null}
      {quoteExpiry === undefined ? null : <PriceHold seconds={quoteExpiry} />}
    </div>
  );
}
