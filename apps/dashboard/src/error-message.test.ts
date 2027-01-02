import { DESTINATION_REFUSAL_CODES } from '@zkpay/core';
import { describe, expect, it } from 'vitest';
import { ApiError } from './api/client.ts';
import { isDeclined, messageOf } from './error-message.ts';

function refusal(code: string, reason?: string): ApiError {
  return new ApiError(
    { status: 422, code, ...(reason === undefined ? {} : { reason }) },
    `The API said ${code}.`,
  );
}

describe('messageOf', () => {
  it.each([
    ['of an error', new Error('No answer.'), 'No answer.'],
    ['of the plain object a wallet throws', { code: -32603, message: 'Internal' }, 'Internal'],
    ['of an API refusal', refusal('conflict'), 'The API said conflict.'],
  ])('gives the message %s', (_, error, message) => {
    expect(messageOf(error)).toBe(message);
  });

  it.each([undefined, null, 'text', 5, {}, { message: '' }, { message: 7 }])(
    'has words for %j too',
    (error) => {
      expect(messageOf(error)).toBe('Something went wrong. Try again.');
    },
  );

  it.each([
    ['a contract that takes no coins', refusal(DESTINATION_REFUSAL_CODES.rejectsNative), /can't receive ETH/],
    ['a token account', refusal('invalid', DESTINATION_REFUSAL_CODES.tokenAccount), /token account, not a wallet/],
    ['a program', refusal('invalid', DESTINATION_REFUSAL_CODES.executable), /belongs to a program/],
    ['an account of a program', refusal('invalid', DESTINATION_REFUSAL_CODES.programOwned), /belongs to a program/],
    ['a Sui object', refusal('invalid', DESTINATION_REFUSAL_CODES.isObject), /This is a Sui object/],
  ])('explains why the address is refused: %s', (_, error, words) => {
    expect(messageOf(error)).toMatch(words);
  });
});

describe('isDeclined', () => {
  it('knows the answer of a person who said no in the wallet', () => {
    expect(isDeclined({ code: 4001 })).toBe(true);
    expect(isDeclined(new Error('Timeout'))).toBe(false);
  });
});
