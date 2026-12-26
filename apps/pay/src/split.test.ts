import { computeEip155Fee } from '@zkpay/sdk/evm/sweep';
import { computeSolanaFee } from '@zkpay/sdk/solana';
import { computeSuiFee } from '@zkpay/sdk/sui/sweep';
import { describe, expect, it } from 'vitest';
import { splitOf } from './split.ts';

const AMOUNTS = [2n, 199n, 200n, 201n, 399n, 400n, 100_000_000n, 123_456_789n, 10n ** 24n + 1n];

describe('splitOf', () => {
  it.each([
    ['EVM', computeEip155Fee],
    ['Solana', computeSolanaFee],
    ['Sui', computeSuiFee],
  ])('splits every amount like the %s contract', (_family, contract) => {
    for (const amount of AMOUNTS) {
      const { merchant, fee } = contract(amount);
      expect(splitOf(amount)).toEqual({ recipient: merchant, fee });
    }
  });

  it('rounds the fee up, so that half a cent of 100.00 USDC is not lost', () => {
    expect(splitOf(100_000_000n)).toEqual({ recipient: 99_500_000n, fee: 500_000n });
    expect(splitOf(100_000_001n)).toEqual({ recipient: 99_500_000n, fee: 500_001n });
  });

  it.each([0n, 1n])('moves nothing for %s base units', (amount) => {
    expect(splitOf(amount)).toBeUndefined();
  });
});
