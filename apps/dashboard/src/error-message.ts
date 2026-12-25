const UNKNOWN_FAILURE = 'Something went wrong. Try again.';

/** Wallets reject with plain objects as well as with errors. */
export function messageOf(error: unknown): string {
  const message = fieldOf(error, 'message');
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
