import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { describe, expect, it } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { NodeProblem, solanaTestNodes, type NodeAnswers } from '../../test/solana-node.ts';
import { fetchSolanaAccountExists, fetchSolanaMinimumRent, fetchSolanaMintInfo } from './nodes.ts';

const URL = 'https://node.example.test';
const MINT = keyOf(4);

function nodeWith(answers: NodeAnswers) {
  return solanaTestNodes(() => answers);
}

describe('asking a Solana node', () => {
  it('reads the minimum balance of an account in lamports', async () => {
    const { fetchFn, calls } = nodeWith({ getMinimumBalanceForRentExemption: () => 2_039_280 });

    expect(await fetchSolanaMinimumRent(URL, 165, fetchFn)).toBe(2_039_280n);
    expect(calls).toEqual([{ url: URL, method: 'getMinimumBalanceForRentExemption', params: [165] }]);
  });

  it.each([
    ['exists', { value: { owner: TOKEN_PROGRAM_ID } }, true],
    ['does not exist', { value: null }, false],
  ])('says that an account %s', async (_case, result, exists) => {
    const { fetchFn } = nodeWith({ getAccountInfo: () => result });

    expect(await fetchSolanaAccountExists(URL, MINT, fetchFn)).toBe(exists);
  });

  it.each([TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID])('reads a mint of the program %s', async (owner) => {
    const data = new Uint8Array(82);
    data[44] = 9;
    const { fetchFn } = nodeWith({
      getAccountInfo: () => ({ value: { owner, data: [Buffer.from(data).toString('base64'), 'base64'] } }),
    });

    expect(await fetchSolanaMintInfo(URL, MINT, fetchFn)).toMatchObject({ decimals: 9, tokenProgramId: owner });
  });

  it.each([
    ['is not there', null],
    ['is no mint', { owner: TOKEN_PROGRAM_ID, data: ['AAAA', 'base64'] }],
  ])('fails for a mint that %s', async (_case, value) => {
    const { fetchFn } = nodeWith({ getAccountInfo: () => ({ value }) });

    await expect(fetchSolanaMintInfo(URL, MINT, fetchFn)).rejects.toThrow(MINT);
  });

  it.each([
    ['an error', new NodeProblem({ error: { code: -32005, message: 'Node is behind' } }), 'Solana RPC -32005: Node is behind'],
    ['a refusal of the server', new NodeProblem({}, 429), 'Solana RPC HTTP 429'],
    ['nothing', new NodeProblem({ id: 1 }), 'missing result'],
  ])('fails with %s as the answer', async (_case, problem, message) => {
    const { fetchFn } = nodeWith({ getMinimumBalanceForRentExemption: () => problem });

    await expect(fetchSolanaMinimumRent(URL, 165, fetchFn)).rejects.toThrow(message);
  });
});
