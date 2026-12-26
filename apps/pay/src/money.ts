import { formatDisplayAmount } from '@zkpay/i18n';
import type { Asset } from '@zkpay/registry';
import type { Language } from './language.tsx';
import { PAY_REGISTRY, nativeDecimals } from './registry.ts';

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

function coinOf({ symbol, decimals, standard }: Asset): Coin {
  return { symbol, decimals, isNative: standard === 'native' };
}

export function listedCoin(caip19: string): Coin | undefined {
  const asset = PAY_REGISTRY.getAsset(caip19);
  return asset && coinOf(asset);
}

/** What the network takes its fees in. */
export function nativeCoinOf(caip2: string): Coin {
  const { assets } = PAY_REGISTRY.getSnapshot();
  const asset = assets.find(({ network, standard }) => network === caip2 && standard === 'native');
  return asset ? coinOf(asset) : { symbol: undefined, decimals: nativeDecimals(caip2.split(':')[0]), isNative: true };
}
