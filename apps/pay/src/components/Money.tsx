import type { ComponentProps } from 'react';
import { useLanguage } from '../language.tsx';
import { formatMoney, type Coin } from '../money.ts';

interface MoneyProps extends Omit<ComponentProps<'bdi'>, 'children'> {
  readonly amount: bigint;
  readonly coin: Coin;
}

export function Money({ amount, coin, ...props }: MoneyProps) {
  const language = useLanguage();
  return <bdi {...props}>{formatMoney(amount, coin, language)}</bdi>;
}
