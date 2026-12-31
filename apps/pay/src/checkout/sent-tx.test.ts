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

const evmReceipt = (status: string): object => ({ result: { status } });
const solanaStatus = (confirmationStatus: string, err: unknown = null): object => ({
  result: { value: [{ err, confirmationStatus }] },
});
const suiEffects = (effects: object): object => ({ data: { transaction: { effects } } });

const SOLANA = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';
const SUI = 'sui:testnet';
const SOLANA_ERROR = { InstructionError: [0, 'Custom'] };

describe.each([
  {
    network: 'an EVM network',
    caip2: 'eip155:84532',
    included: evmReceipt('0x1'),
    failed: evmReceipt('0x0'),
    unknown: { result: null },
  },
  {
    network: 'Solana',
    caip2: SOLANA,
    included: solanaStatus('confirmed'),
    failed: solanaStatus('confirmed', SOLANA_ERROR),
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

  it.each([
    ['is included once a source has seen it go through', [included], INCLUDED],
    ['is waited for while no source knows it', [unknown], PENDING],
    ['is waited for while no source answers', [undefined, refusal], PENDING],
    ['is looked up in the next source when one gives no answer', [undefined, refusal, included], INCLUDED],
    ['has failed when the only source says so', [failed], FAILED],
    ['has failed when two sources say so', [failed, undefined, failed], FAILED],
    ['is still waited for when the second source does not know it', [failed, unknown], PENDING],
    ['is still waited for when nobody confirms the failure', [failed, undefined], PENDING],
    ['is included when the second source has seen it go through', [failed, included], INCLUDED],
  ])('%s', async (_case, answers, state) => {
    expect(await probe(caip2, ...answers)).toEqual(state);
  });
});

it.each([null, SOLANA_ERROR])('waits while Solana could still drop the block of a transaction, with the error %o', async (error) => {
  expect(await probe(SOLANA, solanaStatus('processed', error))).toEqual(PENDING);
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

  it('is only asked after a failure, and not needed to know about it', async () => {
    const withoutReasons = (question: string): object =>
      question.includes('effectsJson') ? { errors: [{ message: 'Unknown field' }] } : suiEffects({ status: 'FAILURE' });
    const { fetchFn, state } = askAbout(SUI, suiEffects({ status: 'SUCCESS' }));

    expect(await probe(SUI, withoutReasons)).toEqual(FAILED);
    expect(await state).toEqual(INCLUDED);
    expect(fetchFn).toHaveBeenCalledOnce();
  });
});
