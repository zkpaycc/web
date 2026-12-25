import { CopyButton } from '@zkpay/ui/components/copy-button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { NetworkBadge } from '@zkpay/ui/payment/network-badge';
import type { ReactNode } from 'react';
import { MainAmount } from '../../components/MainAmount.tsx';
import { useLanguage } from '../../language.tsx';
import { coinName, formatMoney } from '../../money.ts';
import type { PaymentTerms } from '../../pipeline.ts';

interface RecordHeadingProps {
  readonly terms: PaymentTerms;
  readonly children?: ReactNode;
}

export function RecordHeading({ terms: { coin, decoded, display, paymentRef }, children }: RecordHeadingProps) {
  const language = useLanguage();
  const { record: text } = language.text;
  const { amount } = decoded.terms;
  const asked =
    amount === undefined ? text.anyAmount(coinName(coin, language)) : formatMoney(amount, coin, language);
  return (
    <div className="flex flex-col gap-3">
      <h1>
        <span className="block text-sm font-medium text-muted-foreground">{text.title}</span>{' '}
        <MainAmount>{asked}</MainAmount>
      </h1>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
        {children}
        <NetworkBadge name={display.networkName} testnet={display.testnet} />
        <span className="inline-flex items-center gap-1 text-muted-foreground">
          {text.ref} <CopyValue className="text-foreground">{paymentRef}</CopyValue>
          <CopyButton variant="ghost" size="icon-sm" value={paymentRef} label={text.copyRef} />
        </span>
      </div>
    </div>
  );
}
