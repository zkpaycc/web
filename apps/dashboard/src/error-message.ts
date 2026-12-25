import { DESTINATION_REFUSAL_CODES } from '@zkpay/core';

const UNKNOWN_FAILURE = 'Something went wrong. Try again.';

const { eip155, solana, sui } = DESTINATION_REFUSAL_CODES;

/** The API names what is wrong with a refused address. These are the words for the merchant. */
const REFUSED_ADDRESSES: Readonly<Record<string, string>> = {
  [eip155.rejectsNative]:
    "This address can't receive ETH or other native coins. Anything sent to it in a native coin would be stuck, so we can't use it. Paste a wallet address instead.",
  [solana.tokenAccount]:
    'This is a token account, not a wallet. Payments sent here would be stuck. Paste your wallet address instead.',
  [solana.executable]:
    'This address belongs to a program, not a wallet. Payments sent here would be stuck. Paste your wallet address instead.',
  [solana.programOwned]:
    'This address belongs to a program, not a wallet. Payments sent here would be stuck. Paste your wallet address instead.',
  [sui.isObject]:
    'This is a Sui object, not an address. Coins sent to it could be stuck. Paste your wallet address instead.',
};

/** Wallets reject with plain objects as well as with errors. */
export function messageOf(error: unknown): string {
  const cause = fieldOf(error, 'reason') ?? fieldOf(error, 'code');
  const message = REFUSED_ADDRESSES[String(cause)] ?? fieldOf(error, 'message');
  return typeof message === 'string' && message !== '' ? message : UNKNOWN_FAILURE;
}

const DECLINED_IN_WALLET = 4001;

export function isDeclined(error: unknown): boolean {
  return fieldOf(error, 'code') === DECLINED_IN_WALLET;
}

function fieldOf(error: unknown, name: string): unknown {
  return typeof error === 'object' && error !== null
    ? (error as Readonly<Record<string, unknown>>)[name]
    : undefined;
}
