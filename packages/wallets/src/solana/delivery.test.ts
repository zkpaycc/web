import { describe, expect, it, vi } from 'vitest';
import { passSeconds, useTestClock } from '../../test/clock.ts';
import { CONFIRMED, LAST_VALID_BLOCK_HEIGHT, chainAt, failedSimulation } from '../../test/solana-chain.ts';
import { NodeProblem, solanaTestNodes, type NodeAnswers } from '../../test/solana-node.ts';
import { SIGNATURE } from '../../test/solana-wallet.ts';
import { nodesOf } from '../rpc-nodes.ts';
import { encodeBase58 } from './base58.ts';
import {
  deliverSolanaTransaction,
  resumeSolanaTransaction,
  type SignedSolanaTransaction,
} from './delivery.ts';

const SIGNED: SignedSolanaTransaction = {
  signature: encodeBase58(SIGNATURE),
  transaction: 'c2lnbmVk',
  lastValidBlockHeight: LAST_VALID_BLOCK_HEIGHT,
};
const NODE = 'https://node.example.test';
const OTHER_NODE = 'https://other-node.example.test';
const BOTH_NODES = { rpcUrl: NODE, fallbackRpcUrls: [OTHER_NODE] };
const NOT_FOUND = chainAt(200);
const FOUND = chainAt(200, CONFIRMED);
const NOT_ENOUGH_MONEY = { InstructionError: [2, { Custom: 1 }] };

const isNotSent = (reason: string): unknown => expect.objectContaining({ name: 'NotSentError', reason });

function unreachable(): never {
  throw new TypeError('Failed to fetch');
}

function endOf(promise: Promise<string>) {
  const onEnd = vi.fn<(end: unknown) => void>();
  promise.then(onEnd, onEnd);
  return onEnd;
}

useTestClock();

describe('delivering a transaction', () => {
  function deliverTo(first: NodeAnswers, second: NodeAnswers = FOUND) {
    const { fetchFn, callsTo } = solanaTestNodes((url) => (url === NODE ? first : second));
    const onEnd = endOf(deliverSolanaTransaction(SIGNED, nodesOf({ ...BOTH_NODES, fetchFn })));
    return { onEnd, sentTo: () => callsTo('sendTransaction').map(({ url }) => url), callsTo };
  }

  it('sends it to the first node, which tries it on its latest confirmed block', async () => {
    const { onEnd, callsTo } = deliverTo(FOUND);

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
    expect(callsTo('sendTransaction')).toEqual([
      {
        url: NODE,
        method: 'sendTransaction',
        params: [
          SIGNED.transaction,
          { encoding: 'base64', maxRetries: 0, skipPreflight: false, preflightCommitment: 'confirmed' },
        ],
      },
    ]);
  });

  it('names it by its own signature, whatever the node answers', async () => {
    const { onEnd } = deliverTo({ ...FOUND, sendTransaction: () => 'SomethingElse' });

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
  });

  it.each<[string, () => unknown]>([
    ['lets nobody in', () => new NodeProblem({}, 403)],
    ['is too busy', () => new NodeProblem({}, 429)],
    ['is behind', () => new NodeProblem({ error: { code: -32005, message: 'Node is behind' } })],
  ])('sends it to the next node when the first one %s', async (_case, sendTransaction) => {
    const { onEnd, sentTo } = deliverTo({ ...NOT_FOUND, sendTransaction });

    await passSeconds(0);

    expect(sentTo()).toEqual([NODE, OTHER_NODE]);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
  });

  it.each<[string, unknown]>([
    ['fails when a node tries it', failedSimulation(NOT_ENOUGH_MONEY)],
    ['has a wrong signature', new NodeProblem({ error: { code: -32003, message: 'No match' } })],
    ['can not be read', new NodeProblem({ error: { code: -32602, message: 'Too large' } })],
  ])('sends it nowhere else when it %s', async (_case, answer) => {
    const { onEnd, sentTo } = deliverTo({ ...NOT_FOUND, sendTransaction: () => answer });

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(isNotSent('refused'));
    await passSeconds(60);
    expect(sentTo()).toEqual([NODE]);
  });

  it('knows that nothing was sent when no node lets the page in', async () => {
    const closed = { ...NOT_FOUND, sendTransaction: () => new NodeProblem({}, 403) };
    const { onEnd } = deliverTo(closed, closed);

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(isNotSent('refused'));
    expect(onEnd.mock.calls[0]?.[0]).toMatchObject({ message: 'Solana RPC HTTP 403' });
  });

  it('goes on when every node is too busy for the moment', async () => {
    const busy = { ...NOT_FOUND, sendTransaction: () => new NodeProblem({}, 429) };
    const { onEnd, sentTo } = deliverTo(busy, busy);

    await passSeconds(3);

    expect(onEnd).not.toHaveBeenCalled();
    expect(sentTo()).toEqual([NODE, OTHER_NODE, NODE, OTHER_NODE]);
  });

  it.each([LAST_VALID_BLOCK_HEIGHT + 1, LAST_VALID_BLOCK_HEIGHT + 5_000])(
    'sends nothing that the wallet has signed too late, at block %i',
    async (blockHeight) => {
      const { onEnd, sentTo } = deliverTo(chainAt(blockHeight), chainAt(blockHeight));

      await passSeconds(0);

      expect(onEnd).toHaveBeenCalledExactlyOnceWith(isNotSent('expired'));
      expect(sentTo()).toEqual([]);
    },
  );

  it.each<[string, NodeAnswers]>([
    ['it was signed in the last moment', chainAt(LAST_VALID_BLOCK_HEIGHT)],
    ['no node tells which block is the last', { ...NOT_FOUND, getEpochInfo: unreachable }],
  ])('sends it also when %s', async (_case, answers) => {
    const { sentTo } = deliverTo(answers, answers);

    await passSeconds(0);

    expect(sentTo()).toEqual([NODE]);
  });

  it('needs only one node to know that it was signed too late', async () => {
    const silent = { ...NOT_FOUND, getEpochInfo: () => new Promise(() => undefined) };
    const { onEnd, sentTo } = deliverTo(silent, chainAt(LAST_VALID_BLOCK_HEIGHT + 1));

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(isNotSent('expired'));
    expect(sentTo()).toEqual([]);
  });

  it.each<[string, () => unknown]>([
    ['the connection is lost', unreachable],
    ['the node does not answer', () => new Promise(() => undefined)],
    ['the server times out', () => new NodeProblem({}, 408)],
    ['the server has a problem', () => new NodeProblem({}, 502)],
    ['the node has a problem', () => new NodeProblem({ error: { code: -32603, message: 'Internal' } })],
    ['the network has it already', () => failedSimulation('AlreadyProcessed')],
    ['the node does not know its blockhash yet', () => failedSimulation('BlockhashNotFound')],
    ['the node does not say why it fails', () => new NodeProblem({ error: { code: -32002, message: 'No' } })],
  ])('may have sent it when %s, and asks the network', async (_case, sendTransaction) => {
    const { onEnd, sentTo } = deliverTo({ ...FOUND, sendTransaction }, NOT_FOUND);

    await passSeconds(10);

    expect(sentTo()).toEqual([NODE]);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
  });
});

describe('following a transaction', () => {
  it('sends nothing when the network has it already', async () => {
    const { fetchFn, callsTo } = solanaTestNodes(() => FOUND);

    expect(await resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn })).toBe(SIGNED.signature);
    expect(callsTo('sendTransaction')).toEqual([]);
  });

  it('sends the same bytes every two seconds until the network has confirmed them', async () => {
    let answers = NOT_FOUND;
    const { fetchFn, callsTo } = solanaTestNodes(() => answers);
    const onEnd = endOf(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn }));

    await passSeconds(5);
    const again = [SIGNED.transaction, { encoding: 'base64', maxRetries: 0, skipPreflight: true }];
    expect(callsTo('sendTransaction').map(({ params }) => params)).toEqual([again, again]);
    answers = chainAt(210, { ...CONFIRMED, confirmationStatus: 'processed' });
    await passSeconds(2);
    expect(onEnd).not.toHaveBeenCalled();
    answers = chainAt(211, CONFIRMED);
    await passSeconds(2);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
  });

  it('finds it also after the node has moved it from its memory into its history', async () => {
    const { fetchFn, callsTo } = solanaTestNodes(() =>
      chainAt(5_000, { ...CONFIRMED, confirmationStatus: 'finalized' }),
    );

    expect(await resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn })).toBe(SIGNED.signature);
    expect(callsTo('getSignatureStatuses')[0]?.params).toEqual([
      [SIGNED.signature],
      { searchTransactionHistory: true },
    ]);
  });

  it('tells when it has failed on the network', async () => {
    const { fetchFn } = solanaTestNodes(() => chainAt(200, { ...CONFIRMED, err: NOT_ENOUGH_MONEY }));

    await expect(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn })).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'failed',
      cause: NOT_ENOUGH_MONEY,
    });
  });

  it('takes no failure for final that the network has not confirmed', async () => {
    const failing = { confirmationStatus: 'processed', err: NOT_ENOUGH_MONEY };
    const { fetchFn } = solanaTestNodes(() => chainAt(200, failing));
    const onEnd = endOf(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn }));

    await passSeconds(10);

    expect(onEnd).not.toHaveBeenCalled();
  });

  it('asks nothing any more once it knows', async () => {
    const { fetchFn, calls } = solanaTestNodes((url) => (url === NODE ? FOUND : NOT_FOUND));
    await resumeSolanaTransaction(SIGNED, { ...BOTH_NODES, fetchFn });
    await passSeconds(0);
    const { length } = calls;

    await passSeconds(60);

    expect(calls).toHaveLength(length);
  });
});

describe('a transaction that the network does not know', () => {
  function endAt(blockHeight: number, change: NodeAnswers = {}) {
    const { fetchFn } = solanaTestNodes(() => ({ ...chainAt(blockHeight), ...change }));
    return endOf(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn }));
  }

  it.each<[string, number, NodeAnswers]>([
    ['as long as a block can hold it that is not final', LAST_VALID_BLOCK_HEIGHT, {}],
    [
      'when the answer about it is older than that block',
      LAST_VALID_BLOCK_HEIGHT + 1,
      { getSignatureStatuses: () => ({ context: { slot: LAST_VALID_BLOCK_HEIGHT }, value: [null] }) },
    ],
    [
      'when the answer about it is empty',
      LAST_VALID_BLOCK_HEIGHT + 1,
      { getSignatureStatuses: () => ({ context: { slot: LAST_VALID_BLOCK_HEIGHT + 100 }, value: [] }) },
    ],
    [
      'when the answer about the blocks makes no sense',
      LAST_VALID_BLOCK_HEIGHT + 1,
      { getEpochInfo: () => ({ value: null }) },
    ],
  ])('may still arrive %s', async (_case, blockHeight, change) => {
    const onEnd = endAt(blockHeight, change);

    await passSeconds(60);

    expect(onEnd).not.toHaveBeenCalled();
  });

  it('has expired once all blocks are final that can hold it', async () => {
    const onEnd = endAt(LAST_VALID_BLOCK_HEIGHT + 1);

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(isNotSent('expired'));
  });

  it('is looked for in final blocks, because others can still be replaced', async () => {
    const { fetchFn, callsTo } = solanaTestNodes(() => FOUND);

    await resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn });

    expect(callsTo('getEpochInfo')[0]?.params).toEqual([{ commitment: 'finalized' }]);
  });

  it('may have arrived unnoticed when it is so long ago that the node may have forgotten it', async () => {
    const onEnd = endAt(LAST_VALID_BLOCK_HEIGHT + 101);

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledOnce();
    expect(onEnd.mock.calls[0]?.[0]).toMatchObject({
      name: 'Error',
      message: expect.stringContaining(SIGNED.signature) as string,
    });
  });
});

describe('following a transaction on several nodes', () => {
  function followOn(first: NodeAnswers, second: NodeAnswers) {
    const { fetchFn, callsTo } = solanaTestNodes((url) => (url === NODE ? first : second));
    return { callsTo, onEnd: endOf(resumeSolanaTransaction(SIGNED, { ...BOTH_NODES, fetchFn })) };
  }

  it('sends it to all of them', async () => {
    const { callsTo } = followOn(NOT_FOUND, NOT_FOUND);

    await passSeconds(2);

    expect(callsTo('sendTransaction').map(({ url }) => url)).toEqual([NODE, OTHER_NODE]);
  });

  it.each<[string, NodeAnswers]>([
    ['does not answer', { ...NOT_FOUND, getEpochInfo: () => new Promise(() => undefined) }],
    ['can not be reached', { ...NOT_FOUND, getEpochInfo: unreachable }],
    ['refuses to answer', { ...NOT_FOUND, getEpochInfo: () => new NodeProblem({}, 429) }],
    ['may have forgotten it', chainAt(LAST_VALID_BLOCK_HEIGHT + 200)],
  ])('needs only one that knows when another one %s', async (_case, broken) => {
    const { onEnd } = followOn(broken, FOUND);

    await passSeconds(0);

    expect(onEnd).toHaveBeenCalledExactlyOnceWith(SIGNED.signature);
  });

  it('asks a node once that is given twice', async () => {
    const { fetchFn, callsTo } = solanaTestNodes(() => FOUND);

    await resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fallbackRpcUrls: [NODE, NODE], fetchFn });

    expect(callsTo('getEpochInfo')).toHaveLength(1);
  });
});

describe('nodes that say nothing', () => {
  it.each<[string, () => unknown]>([
    ['never answer', () => new Promise(() => undefined)],
    ['can not be reached', unreachable],
    ['answer with nothing', () => null],
  ])('are asked again and again when they %s, but not for ever', async (_case, getEpochInfo) => {
    const { fetchFn } = solanaTestNodes(() => ({ ...NOT_FOUND, getEpochInfo }));
    const onEnd = endOf(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn }));

    await passSeconds(100);
    expect(onEnd).not.toHaveBeenCalled();
    await passSeconds(15 * 60);

    expect(onEnd).toHaveBeenCalledOnce();
    expect(onEnd.mock.calls[0]?.[0]).toMatchObject({ name: 'Error' });
  });

  it('get another chance after every answer', async () => {
    let answers: NodeAnswers = {};
    const { fetchFn } = solanaTestNodes(() => answers);
    const onEnd = endOf(resumeSolanaTransaction(SIGNED, { rpcUrl: NODE, fetchFn }));

    for (let round = 0; round < 3; round += 1) {
      answers = {};
      await passSeconds(100);
      answers = NOT_FOUND;
      await passSeconds(2);
    }

    expect(onEnd).not.toHaveBeenCalled();
  });
});
