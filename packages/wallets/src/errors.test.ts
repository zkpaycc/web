import { describe, expect, it } from 'vitest';
import { NotSentError, beforeSending, whileSending } from './errors.ts';

function throwing(error: unknown): () => never {
  return () => {
    throw error;
  };
}

function errorOf(step: Promise<unknown>): Promise<unknown> {
  return step.then(
    () => undefined,
    (error: unknown) => error,
  );
}

const DECLINES: readonly (readonly [string, unknown])[] = [
  ['the code of EIP-1193', Object.assign(new Error('MetaMask Tx Signature: denied'), { code: 4001 })],
  ['a plain object with that code', { code: 4001, message: 'No' }],
  [
    'the code of the Wallet Standard',
    Object.assign(new Error('Rejected'), { context: { __code: 4_001_000 } }),
  ],
  ['"User rejected the request."', new Error('User rejected the request.')],
  ['"User rejection"', new Error('User rejection')],
  ['"User denied transaction signature"', new Error('User denied transaction signature')],
  ['"User has declined"', new Error('User has declined')],
  ['"user canceled"', new Error('user canceled')],
  ['"Rejected from user"', new Error('Rejected from user')],
  ['"Request was cancelled by the user"', new Error('Request was cancelled by the user')],
];

const OTHER_TROUBLE: readonly (readonly [string, unknown])[] = [
  ['an error of the wallet', Object.assign(new Error('Internal error'), { code: -32603 })],
  [
    'a refusal by the network',
    new Error('Transaction is rejected as invalid by more than 1/3 of validators'),
  ],
  ['a bad signature of the user', new Error('Invalid user signature: transaction rejected')],
  ['nothing at all', undefined],
  ['a text', 'Locked'],
];

describe('a user who says no', () => {
  it.each(DECLINES)('is recognized by %s, before and while sending', async (_sign, error) => {
    for (const guard of [beforeSending, whileSending]) {
      const thrown = await errorOf(guard(throwing(error)));

      expect(thrown).toBeInstanceOf(NotSentError);
      expect(thrown).toMatchObject({ reason: 'declined', cause: error });
    }
  });
});

describe('any other trouble', () => {
  it.each(OTHER_TROUBLE)('before sending proves that nothing was sent: %s', async (_case, error) => {
    const thrown = await errorOf(beforeSending(throwing(error)));

    expect(thrown).toBeInstanceOf(NotSentError);
    expect(thrown).toMatchObject({ reason: 'other', cause: error });
  });

  it.each(OTHER_TROUBLE)('while sending proves nothing and stays as it is: %s', async (_case, error) => {
    expect(await errorOf(whileSending(throwing(error)))).toBe(error);
  });
});

describe('a NotSentError', () => {
  it('keeps the words and the code of the wallet', async () => {
    const thrown = await errorOf(beforeSending(throwing({ code: -32002, message: 'Already open' })));

    expect(thrown).toMatchObject({ name: 'NotSentError', message: 'Already open', code: -32002 });
  });

  it('passes through unchanged, so that the first reason counts', async () => {
    const first = new NotSentError('no-account', 'Phantom opened no account.');

    expect(await errorOf(beforeSending(() => whileSending(throwing(first))))).toBe(first);
  });
});

describe('a step that works', () => {
  it.each([beforeSending, whileSending])('gives its result', async (guard) => {
    expect(await guard(() => Promise.resolve('fine'))).toBe('fine');
  });
});
