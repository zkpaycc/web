export type NotSentReason =
  | 'declined'
  | 'wrong-network'
  | 'no-account'
  | 'unsupported'
  /** The wallet signed something else than the page asked for. */
  | 'changed'
  /** Every node turned the transaction away, for example because the balance is too low. */
  | 'refused'
  /** The network took the transaction, but it failed there and moved nothing. */
  | 'failed'
  /** The network did not take the transaction in time and never will. */
  | 'expired'
  | 'no-node'
  | 'other';

/**
 * Nothing was sent, or what was sent can no longer arrive: asking the user again can't pay twice.
 * After any other error of a function that sends, the transaction may be on its way.
 */
export class NotSentError extends Error {
  override readonly name: string = 'NotSentError';
  readonly reason: NotSentReason;
  readonly code: number | undefined;

  constructor(reason: NotSentReason, message: string, options?: ErrorOptions) {
    super(message, options);
    this.reason = reason;
    this.code = codeOf(options?.cause);
  }
}

/** For every step until the wallet is asked to send: whatever goes wrong there, nothing was sent. */
export async function beforeSending<T>(step: () => T | Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (error: unknown) {
    throw notSent(error);
  }
}

/** For the request to send itself: only a user who said no proves that nothing was sent. */
export async function whileSending<T>(step: () => T | Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (error: unknown) {
    if (isDeclined(error)) throw notSent(error);
    throw error;
  }
}

function notSent(error: unknown): NotSentError {
  if (error instanceof NotSentError) return error;
  return new NotSentError(isDeclined(error) ? 'declined' : 'other', messageOf(error), { cause: error });
}

/** EIP-1193, which many Solana wallets follow too. */
const USER_REJECTED_REQUEST = 4001;
/** `WALLET_STANDARD_ERROR__USER__REQUEST_REJECTED` in `@wallet-standard/errors`. */
const STANDARD_USER_REJECTED_REQUEST = 4_001_000;
/** Wallets without a code put it into words, like "User rejected the request" or "Rejected from user". */
const USER_SAID_NO =
  /\buser (?:has )?(?:reject|den[iy]|declin|cancel)|(?:reject|deni|declin|cancel)\w* (?:by|from) (?:the )?user\b/i;

function isDeclined(error: unknown): boolean {
  return (
    codeOf(error) === USER_REJECTED_REQUEST ||
    standardCodeOf(error) === STANDARD_USER_REJECTED_REQUEST ||
    USER_SAID_NO.test(messageOf(error))
  );
}

function codeOf(error: unknown): number | undefined {
  const code = fieldOf(error, 'code');
  return typeof code === 'number' ? code : undefined;
}

function standardCodeOf(error: unknown): unknown {
  return fieldOf(fieldOf(error, 'context'), '__code');
}

/** MetaMask rejects with the plain error object of a JSON-RPC answer. */
export function messageOf(error: unknown): string {
  const message = fieldOf(error, 'message');
  return typeof message === 'string' ? message : '';
}

export function fieldOf(value: unknown, field: string): unknown {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[field] : undefined;
}
