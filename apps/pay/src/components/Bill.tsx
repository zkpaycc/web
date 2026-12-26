import { cn } from 'cn';
import { useText } from '../language.tsx';
import type { Coin } from '../money.ts';
import { splitOf } from '../split.ts';
import { Money } from './Money.tsx';

interface LineProps {
  readonly name: string;
  readonly amount: bigint | undefined;
  readonly coin: Coin;
  readonly isTotal?: boolean;
}

function Line({ name, amount, coin, isTotal = false }: LineProps) {
  return (
    <div className={cn('flex flex-wrap justify-between gap-x-4', isTotal && 'border-t pt-2 text-base font-semibold')}>
      <dt className={isTotal ? undefined : 'text-muted-foreground'}>{name}</dt>
      <dd className="tabular-nums">{amount === undefined ? '-' : <Money amount={amount} coin={coin} />}</dd>
    </div>
  );
}

interface BillProps {
  readonly amount: bigint | undefined;
  readonly coin: Coin;
  readonly from: string;
  readonly to: string;
}

export function Bill({ amount, coin, from, to }: BillProps) {
  const { forward: text } = useText();
  const split = amount === undefined ? undefined : splitOf(amount);
  return (
    <dl className="flex flex-col gap-2 text-sm">
      <Line name={from} amount={amount} coin={coin} />
      {amount !== undefined && split === undefined ? null : (
        <>
          <Line name={text.fee} amount={split?.fee} coin={coin} />
          <Line name={to} amount={split?.recipient} coin={coin} isTotal />
        </>
      )}
    </dl>
  );
}
