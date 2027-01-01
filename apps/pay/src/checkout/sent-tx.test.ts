import { numberToHex } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { probeSentTransaction, type SentTxState } from './sent-tx.ts';

const PENDING = { kind: 'pending' };
const INCLUDED = { kind: 'included' };
const FAILED = { kind: 'failed', isContractBusy: false };

type Answer = object | ((question: string) => object) | undefined;

const isWritten = (answer: Answer): answer is (question: string) => object => typeof answer === 'function';

/** One source for each answer. A source without one is down. */
function askAbout(caip2: string, ...answers: readonly Answer[]) {
  const rpcUrls = answers.map((_, index) => `https://${String(index)}.example.test`);
  const fetchFn = vi.fn<typeof fetch>((url, init) => {
    const answer = answers[rpcUrls.indexOf(url as string)];
    if (answer === undefined) return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve(Response.json(isWritten(answer) ? answer(init?.body as string) : answer));
  });
  return { fetchFn, state: probeSentTransaction({ caip2, hash: 'sent-hash', rpcUrls, fetchFn }) };
}

const probe = (caip2: string, ...answers: readonly Answer[]): Promise<SentTxState> => askAbout(caip2, ...answers).state;

/** The registry waits for 100 blocks on Base Sepolia. */
const evmNode =
  (status: string, blocksSince = 100) =>
  (question: string): object =>
    question.includes('eth_blockNumber')
      ? { result: numberToHex(5_000 + blocksSince) }
      : { result: { status, blockNumber: numberToHex(5_000) } };
const solanaStatus = (confirmationStatus: string, err: unknown = null): object => ({
  result: { value: [{ err, confirmationStatus }] },
});
const suiEffects = (effects: object): object => ({ data: { transaction: { effects } } });

const evmNodeWithoutHead = (question: string): object =>
  question.includes('eth_blockNumber') ? { error: { message: 'busy' } } : evmNode('0x0')(question);

const BASE_SEPOLIA = 'eip155:84532';
const BSC_TESTNET = 'eip155:97';
const SOLANA = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
const SUI = 'sui:testnet';
const SOLANA_ERROR = { InstructionError: [0, 'Custom'] };

describe.each([
  {
    network: 'an EVM network',
    caip2: BASE_SEPOLIA,
    included: evmNode('0x1', 0),
    failed: evmNode('0x0'),
    unknown: { result: null },
  },
  {
    network: 'Solana',
    caip2: SOLANA,
    included: solanaStatus('confirmed'),
    failed: solanaStatus('finalized', SOLANA_ERROR),
    unknown: { result: { value: [null] } },
  },
  {
    network: 'Sui',
    caip2: SUI,
    included: suiEffects({ status: 'SUCCESS' }),
    failed: suiEffects({ status: 'FAILURE' }),
    unknown: { data: { transaction: null } },
  },
])('a transaction that was sent on $network', ({ caip2, included, failed, unknown }) => {
  const refusal = { error: { message: 'busy' }, errors: [{ message: 'busy' }] };
  const unreadable = { result: { context: {} }, data: { transaction: 'busy' } };

  it.each([
    ['is included once a source has seen it go through', [included], INCLUDED],
    ['is waited for while no source knows it', [unknown], PENDING],
    ['is waited for while no source answers', [undefined, refusal], PENDING],
    ['is looked up in the next source when one gives no answer', [undefined, refusal, included], INCLUDED],
    ['is looked up in the next source when one says something unreadable', [unreadable, included], INCLUDED],
    ['has failed when the only source says so', [failed], FAILED],
    ['has failed when two sources say so', [failed, undefined, failed], FAILED],
    ['has failed when two sources say so and one does not know it', [failed, unknown, failed], FAILED],
    ['is still waited for when the second source does not know it', [failed, unknown], PENDING],
    ['is still waited for when nobody confirms the failure', [failed, undefined], PENDING],
    ['is included when the second source has seen it go through', [failed, included], INCLUDED],
  ])('%s', async (_case, answers, state) => {
    expect(await probe(caip2, ...answers)).toEqual(state);
  });
});

describe('a payment that the network could still drop from its blocks', () => {
  const finalizedOnBsc =
    (newestFinal: number) =>
    (question: string): object =>
      question.includes('"finalized"')
        ? { result: { number: numberToHex(newestFinal) } }
        : { result: { status: '0x0', blockNumber: numberToHex(5_000) } };

  it.each<readonly [string, string, Answer]>([
    ['99 of 100 blocks after it on an EVM network', BASE_SEPOLIA, evmNode('0x0', 99)],
    ['before BNB Smart Chain calls its block final', BSC_TESTNET, finalizedOnBsc(4_999)],
    ['while the source does not know the newest block', BASE_SEPOLIA, evmNodeWithoutHead],
    ['while Solana has only confirmed it', SOLANA, solanaStatus('confirmed', SOLANA_ERROR)],
    ['while Solana has only processed it', SOLANA, solanaStatus('processed', SOLANA_ERROR)],
  ])('has not failed yet %s', async (_case, caip2, answer) => {
    expect(await probe(caip2, answer)).toEqual(PENDING);
  });

  it('has failed once BNB Smart Chain calls its block final', async () => {
    expect(await probe(BSC_TESTNET, finalizedOnBsc(5_000))).toEqual(FAILED);
  });

  it('is not included yet while Solana has only processed it', async () => {
    expect(await probe(SOLANA, solanaStatus('processed'))).toEqual(PENDING);
  });
});

it('went through when Solana names no error at all', async () => {
  expect(await probe(SOLANA, { result: { value: [{ confirmationStatus: 'finalized' }] } })).toEqual(INCLUDED);
});

it('is looked up in the next source when one on Sui has only errors', async () => {
  const withErrors = { errors: [{ message: 'Request timed out' }], data: { transaction: null } };

  expect(await probe(SUI, withErrors, suiEffects({ status: 'SUCCESS' }))).toEqual(INCLUDED);
});

describe('why Sui did not run a payment', () => {
  const failedBecause = (kind: string): object =>
    suiEffects({ status: 'FAILURE', effectsJson: { status: { success: false, error: { description: 'Not run', kind } } } });

  it.each([
    ['too many payments wanted the contract at once', 'EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION', true],
    ['the contract refused it', 'MOVE_ABORT', false],
  ])('is known when %s', async (_reason, kind, isContractBusy) => {
    expect(await probe(SUI, failedBecause(kind))).toEqual({ kind: 'failed', isContractBusy });
  });

  const withoutReasons = (question: string): object =>
    question.includes('effectsJson') ? { errors: [{ message: 'Unknown field' }] } : suiEffects({ status: 'FAILURE' });

  it('is known when only one of two sources names the reason', async () => {
    const busy = failedBecause('EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION');

    expect(await probe(SUI, busy, withoutReasons)).toEqual({ kind: 'failed', isContractBusy: true });
    expect(await probe(SUI, withoutReasons, busy)).toEqual({ kind: 'failed', isContractBusy: true });
  });

  it('is only asked after a failure, and not needed to know about it', async () => {
    const { fetchFn, state } = askAbout(SUI, suiEffects({ status: 'SUCCESS' }));

    expect(await probe(SUI, withoutReasons)).toEqual(FAILED);
    expect(await state).toEqual(INCLUDED);
    expect(fetchFn).toHaveBeenCalledOnce();
  });
});
