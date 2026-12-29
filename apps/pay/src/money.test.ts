import { NETWORKS } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { IN_ENGLISH } from '../test/english.ts';
import {
  UNKNOWN_COIN,
  coinName,
  describeAmount,
  describeRequest,
  formatAmount,
  formatMoney,
  isUnlisted,
  listedCoin,
  nativeCoinOf,
  type Coin,
} from './money.ts';

const USDC: Coin = { symbol: 'USDC', decimals: 6, isNative: false };
const NATIVE_NO_SYMBOL: Coin = { symbol: undefined, decimals: 9, isNative: true };
const ZERO_DEC: Coin = { symbol: 'PTS', decimals: 0, isNative: false };
const ONE_DEC: Coin = { symbol: 'DEC', decimals: 1, isNative: false };

describe('coins and amounts', () => {
  it('calls a token unlisted when it has no symbol and is not the native coin', () => {
    expect(isUnlisted(UNKNOWN_COIN)).toBe(true);
    expect(isUnlisted(USDC)).toBe(false);
    expect(isUnlisted(NATIVE_NO_SYMBOL)).toBe(false);
  });

  it('names a listed coin, a native coin without a symbol and an unknown token', () => {
    expect(coinName(USDC, IN_ENGLISH)).toBe('USDC');
    expect(coinName(NATIVE_NO_SYMBOL, IN_ENGLISH)).toBe('Native coin');
    expect(coinName(UNKNOWN_COIN, IN_ENGLISH)).toBe('Unknown token');
  });

  it('shows at least two decimals, or fewer when the coin has fewer', () => {
    expect(formatAmount(5n, ZERO_DEC, IN_ENGLISH).display).toBe('5');
    expect(formatAmount(50n, ONE_DEC, IN_ENGLISH).display).toBe('5.0');
    expect(formatAmount(5_000_000n, USDC, IN_ENGLISH).display).toBe('5.00');
  });

  it('shows an unlisted token in its smallest units and every other coin with its name', () => {
    expect(formatMoney(12_345n, UNKNOWN_COIN, IN_ENGLISH)).toBe('12,345 smallest units');
    expect(formatMoney(25_000_000n, USDC, IN_ENGLISH)).toBe('25.00 USDC');
    expect(formatMoney(1_000_000_000n, NATIVE_NO_SYMBOL, IN_ENGLISH)).toBe('1.00 Native coin');
  });

  it('describes a payment of a fixed amount and one of any amount', () => {
    expect(describeAmount(undefined, USDC, IN_ENGLISH)).toBe('USDC');
    expect(describeAmount(25_000_000n, USDC, IN_ENGLISH)).toBe('25.00 USDC');
    expect(describeRequest(25_000_000n, USDC, 'Base', IN_ENGLISH)).toBe('Pay 25.00 USDC on Base');
    expect(describeRequest(undefined, USDC, 'Base', IN_ENGLISH)).toBe('Pay USDC on Base');
  });

  it('finds a listed token, and the native coin of a network that is not listed', () => {
    expect(listedCoin('eip155:8453/erc20:0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913')).toEqual(USDC);
    expect(listedCoin('eip155:8453/erc20:0x0000000000000000000000000000000000000000')).toBeUndefined();

    expect(nativeCoinOf(NETWORKS.BASE)).toEqual({ symbol: 'ETH', decimals: 18, isNative: true });
    expect(nativeCoinOf('eip155:999999')).toEqual({ symbol: undefined, decimals: 18, isNative: true });
    expect(nativeCoinOf('solana:unknown')).toEqual({ symbol: undefined, decimals: 9, isNative: true });
  });
});
