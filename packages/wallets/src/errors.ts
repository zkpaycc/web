export type NotSentReason =
  | 'declined'
  | 'wrong-network'
  | 'no-account'
  | 'unsupported'
  | 'changed'
  | 'refused'
  | 'not-enough'
  | 'too-small'
  | 'recipient-frozen'
  | 'failed'
  | 'expired'
  | 'no-node'
  | 'other';

/** Asking the user again can't pay twice. After any other error the transaction may be on its way. */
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

export async function beforeSending<T>(step: () => T | Promise<T>): Promise<T> {
  try {
    return await step();
  } catch (error: unknown) {
    throw notSent(error);
  }
}

/** Only a user who said no proves that nothing was sent. */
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
