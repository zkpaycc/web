import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from '@zkpay/sdk/solana';
import { describe, expect, it } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { NodeProblem, solanaTestNodes, type NodeAnswers } from '../../test/solana-node.ts';
import { encodeBase64 } from './base64.ts';
import { fetchSolanaAccountExists, fetchSolanaMinimumRent, fetchSolanaMintInfo } from './nodes.ts';

const URL = 'https://node.example.test';
const MINT = keyOf(4);

/** Zeros, apart from the bytes that are given by their position. */
function bytesWith(length: number, values: Readonly<Record<number, number>> = {}): Uint8Array {
  return Uint8Array.from({ length }, (_, position) => values[position] ?? 0);
}

function accountOf(owner: string, data: Uint8Array) {
  return { owner, data: [encodeBase64(data), 'base64'] };
}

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

  describe('about a mint', () => {
    const CLASSIC_MINT = bytesWith(82, { 44: 9, 45: 1 });

    function askAbout(value: unknown) {
      return fetchSolanaMintInfo(URL, MINT, nodeWith({ getAccountInfo: () => ({ value }) }).fetchFn);
    }

    it.each([
      ['the classic token program', TOKEN_PROGRAM_ID, CLASSIC_MINT],
      ['Token-2022', TOKEN_2022_PROGRAM_ID, CLASSIC_MINT],
      ['Token-2022 with extensions', TOKEN_2022_PROGRAM_ID, bytesWith(234, { 44: 9, 45: 1, 165: 1 })],
    ])('reads one of %s', async (_program, owner, data) => {
      expect(await askAbout(accountOf(owner, data))).toEqual({ decimals: 9, tokenProgramId: owner });
    });

    it.each([
      ['does not exist', null],
      ['belongs to another program', accountOf(keyOf(77), CLASSIC_MINT)],
      ['is too short', accountOf(TOKEN_PROGRAM_ID, bytesWith(3))],
      ['is still empty', accountOf(TOKEN_PROGRAM_ID, bytesWith(82))],
      ['holds a balance', accountOf(TOKEN_PROGRAM_ID, bytesWith(165, { 44: 9, 45: 1 }))],
      [
        'holds a balance in Token-2022',
        accountOf(TOKEN_2022_PROGRAM_ID, bytesWith(170, { 44: 9, 45: 1, 165: 2 })),
      ],
    ])('fails for an account that %s', async (_case, value) => {
      await expect(askAbout(value)).rejects.toThrow(MINT);
    });
  });

  it.each([
    [
      'an error',
      new NodeProblem({ error: { code: -32005, message: 'Node is behind' } }),
      'Solana RPC -32005: Node is behind',
    ],
    ['a refusal of the server', new NodeProblem({}, 429), 'Solana RPC HTTP 429'],
    ['nothing', new NodeProblem({ id: 1 }), 'missing result'],
  ])('fails with %s as the answer', async (_case, problem, message) => {
    const { fetchFn } = nodeWith({ getMinimumBalanceForRentExemption: () => problem });

    await expect(fetchSolanaMinimumRent(URL, 165, fetchFn)).rejects.toThrow(message);
  });
});
