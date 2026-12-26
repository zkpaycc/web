import { formatDisplayAmount } from '@zkpay/i18n';
import type { Language } from './language.tsx';
import { PAY_REGISTRY } from './registry.ts';

export interface Coin {
  /** From the registry only. A token can call itself anything. */
  readonly symbol: string | undefined;
  readonly decimals: number;
  readonly isNative: boolean;
}

export const UNKNOWN_COIN: Coin = { symbol: undefined, decimals: 0, isNative: false };

export function isUnlisted({ symbol, isNative }: Coin): boolean {
  return symbol === undefined && !isNative;
}

export function coinName({ symbol, isNative }: Coin, { text }: Language): string {
  return symbol ?? (isNative ? text.coins.nativeCoin : text.coins.unknownToken);
}

export function formatAmount(
  amount: bigint,
  { decimals }: Coin,
  { locale }: Language,
): ReturnType<typeof formatDisplayAmount> {
  return formatDisplayAmount(amount, decimals, locale, Math.min(2, decimals));
}

export function formatMoney(amount: bigint, coin: Coin, language: Language): string {
  const { display } = formatAmount(amount, coin, language);
  return isUnlisted(coin) ? language.text.coins.baseUnits(display) : `${display} ${coinName(coin, language)}`;
}

export function describeAmount(amount: bigint | undefined, coin: Coin, language: Language): string {
  return amount === undefined ? coinName(coin, language) : formatMoney(amount, coin, language);
}

export function describeRequest(
  amount: bigint | undefined,
  coin: Coin,
  networkName: string,
  language: Language,
): string {
  return language.text.amount.pay(describeAmount(amount, coin, language), networkName);
}

export function listedCoin(caip19: string): Coin | undefined {
  const asset = PAY_REGISTRY.getAsset(caip19);
  return asset && { symbol: asset.symbol, decimals: asset.decimals, isNative: asset.standard === 'native' };
}
