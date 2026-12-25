import { describe, expect, it } from 'vitest';
import { IN_ENGLISH } from '../test/english.ts';
import type { Coin } from './money.ts';
import { readTypedAmount } from './typed-amount.ts';

const USDC: Coin = { symbol: 'USDC', decimals: 6, isNative: false };
const SOL: Coin = { symbol: 'SOL', decimals: 9, isNative: true };
const { amount: text } = IN_ENGLISH.text;

describe('readTypedAmount', () => {
  it.each([
    ['12.5', 12_500_000n],
    [' 12.50 ', 12_500_000n],
    ['0.000001', 1n],
    ['1000000', 1_000_000_000_000n],
  ])('reads "%s" exactly', (typed, amount) => {
    expect(readTypedAmount(typed, USDC, {}, IN_ENGLISH)).toEqual({ amount });
  });

  it.each(['', '   '])('takes "%s" for no amount, and for no mistake', (typed) => {
    expect(readTypedAmount(typed, USDC, {}, IN_ENGLISH)).toEqual({});
  });

  it.each([
    ['1,250.50', text.notPlain],
    ['12.', text.notPlain],
    ['-3', text.notPlain],
    ['1e3', text.notPlain],
    ['0.0000001', text.tooManyDecimals(6)],
    ['0', text.zero],
    ['0.00', text.zero],
  ])('says what is wrong with "%s"', (typed, problem) => {
    expect(readTypedAmount(typed, USDC, {}, IN_ENGLISH)).toEqual({ problem });
  });

  it('names the smallest amount that Solana takes, rounded up so that it is not refused itself', () => {
    const costs = { minimum: 890_880n };

    expect(readTypedAmount('0.00089088', SOL, costs, IN_ENGLISH)).toEqual({ amount: 890_880n });
    expect(readTypedAmount('0.000890879', SOL, costs, IN_ENGLISH).problem).toContain('0.0008909 SOL');
  });
});
