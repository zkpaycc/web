import { describe, expect, it } from 'vitest';
import { solanaTestNodes } from '../../test/solana-node.ts';
import { fetchSolanaMinimumRent } from './accounts.ts';

const URL = 'https://node.example.test';

describe('asking a Solana node about accounts', () => {
  it('reads the minimum balance of an account in lamports', async () => {
    const { fetchFn, calls } = solanaTestNodes(() => ({ getMinimumBalanceForRentExemption: () => 2_039_280 }));

    expect(await fetchSolanaMinimumRent(URL, 165, fetchFn)).toBe(2_039_280n);
    expect(calls).toEqual([{ url: URL, method: 'getMinimumBalanceForRentExemption', params: [165] }]);
  });
});
