import { describe, expect, it } from 'vitest';
import { passSeconds, useTestClock } from '../../test/clock.ts';
import { NodeProblem, solanaTestNodes } from '../../test/solana-node.ts';
import { nodesOf } from '../rpc-nodes.ts';
import { askSolanaNode, fetchRecentBlockhash } from './nodes.ts';

const URL = 'https://node.example.test';

function askFor(answer: () => unknown, stop?: AbortSignal): Promise<unknown> {
  const { fetchFn } = solanaTestNodes(() => ({ getSlot: answer }));
  return askSolanaNode({ rpcUrl: URL, fetchFn, ...(stop && { stop }) }, 'getSlot', []);
}

describe('asking a Solana node', () => {
  useTestClock();

  it('gives back the result', async () => {
    const { fetchFn, calls } = solanaTestNodes(() => ({ getBlockTime: () => 1_766_700_000 }));

    expect(await askSolanaNode({ rpcUrl: URL, fetchFn }, 'getBlockTime', [5])).toBe(1_766_700_000);
    expect(calls).toEqual([{ url: URL, method: 'getBlockTime', params: [5] }]);
  });

  it('fails with the words of the node', async () => {
    const error = { code: -32005, message: 'Node is behind', data: { numSlotsBehind: 42 } };

    await expect(askFor(() => new NodeProblem({ error }))).rejects.toMatchObject({
      name: 'SolanaNodeError',
      message: 'Solana RPC -32005: Node is behind',
      httpStatus: 200,
      code: -32005,
      data: { numSlotsBehind: 42 },
    });
  });

  it('fails with the status of a server that does not let the page in', async () => {
    await expect(askFor(() => new NodeProblem({}, 429))).rejects.toMatchObject({
      name: 'SolanaNodeError',
      message: 'Solana RPC HTTP 429',
      httpStatus: 429,
      code: undefined,
    });
  });

  it('fails when the answer has no result', async () => {
    await expect(askFor(() => new NodeProblem({ id: 1 }))).rejects.toThrow('missing result');
  });

  it('waits ten seconds for the answer', async () => {
    const answer = expect(askFor(() => new Promise(() => undefined))).rejects.toThrow('Too slow');

    await passSeconds(10);

    await answer;
  });

  it('stops waiting when nobody needs the answer any more', async () => {
    const stop = new AbortController();
    const answer = expect(askFor(() => new Promise(() => undefined), stop.signal)).rejects.toThrow(
      'Not needed',
    );

    stop.abort(new Error('Not needed'));

    await answer;
  });
});

describe('asking for a recent blockhash', () => {
  it('takes one of a confirmed block, which every node knows soon and which is valid for longest', async () => {
    const value = { blockhash: 'Blockhash', lastValidBlockHeight: 250 };
    const { fetchFn, calls } = solanaTestNodes(() => ({ getLatestBlockhash: () => ({ value }) }));

    expect(await fetchRecentBlockhash(nodesOf({ rpcUrl: URL, fetchFn }))).toMatchObject(value);
    expect(calls).toEqual([
      { url: URL, method: 'getLatestBlockhash', params: [{ commitment: 'confirmed' }] },
    ]);
  });
});
