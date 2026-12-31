import { AssetMark } from '@zkpay/ui/brand/asset-mark';
import { ChainMark } from '@zkpay/ui/brand/chain-mark';
import { Badge } from '@zkpay/ui/components/badge';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { useLanguage } from '../language.tsx';
import { coinName, isUnlisted } from '../money.ts';
import type { PaymentTerms } from '../pipeline.ts';
import { Money } from './Money.tsx';

interface PaymentContextBarProps {
  readonly terms: PaymentTerms;
  readonly amount?: bigint | undefined;
}

export function PaymentContextBar({ terms, amount }: PaymentContextBarProps) {
  const language = useLanguage();
  const { testnet } = useUiStrings();
  const { coin, display } = terms;

  return (
    <div
      data-slot="payment-context-bar"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b bg-muted/25 px-5 py-3.5 sm:px-8"
    >
      <div className="flex min-w-0 items-center gap-2.5 text-sm">
        <span aria-hidden="true" className="flex shrink-0 items-center gap-1.5">
          {isUnlisted(coin) ? null : <AssetMark symbol={coin.symbol} className="size-5" />}
          <ChainMark network={display.networkName} className="size-5" />
        </span>
        {amount !== undefined ? (
          <Money amount={amount} coin={coin} className="font-semibold text-foreground tabular-nums" />
        ) : (
          <span className="font-semibold text-foreground">{coinName(coin, language)}</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>{display.networkName}</span>
        {display.testnet ? <Badge variant="warning">{testnet}</Badge> : null}
      </div>
    </div>
  );
}
