import { NotSentError, SolanaNodeError, type NotSentReason } from '@zkpay/wallets';

export interface WalletProblem {
  readonly kind: 'cancelled' | 'stayed' | 'not_enough' | 'changed' | 'failed';
  readonly detail?: string;
}

const KIND_OF_REASON: Readonly<Partial<Record<NotSentReason, WalletProblem['kind']>>> = {
  declined: 'cancelled',
  'wrong-network': 'stayed',
  changed: 'changed',
};
/** These come with the words of a node. Shown as they are, they would look like those of the wallet. */
const TOLD_BY_A_NODE: ReadonlySet<NotSentReason> = new Set(['refused', 'failed', 'expired', 'no-node']);

/** EIP-1193: the user rejected the request. */
const REJECTED_CODE = 4001;
const REJECTED_RE = /\b(?:reject|denied|declin|cancel)/i;
const NOT_ENOUGH_RE = /\binsufficient\b|\bnot enough\b/i;

function codeOf(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
}

function messageOf(error: unknown): string {
  const message = typeof error === 'object' && error !== null && 'message' in error ? error.message : error;
  return typeof message === 'string' ? message.trim() : '';
}

/** Wallets agree on one error code only, so the rest is read from their words. */
function readWords(error: unknown): WalletProblem {
  const detail = messageOf(error);
  if (codeOf(error) === REJECTED_CODE || REJECTED_RE.test(detail)) return { kind: 'cancelled' };
  if (NOT_ENOUGH_RE.test(detail)) return { kind: 'not_enough' };
  return detail === '' ? { kind: 'failed' } : { kind: 'failed', detail };
}

function isToldByANode(error: unknown): error is Error {
  return (
    error instanceof SolanaNodeError || (error instanceof NotSentError && TOLD_BY_A_NODE.has(error.reason))
  );
}

export function explainWalletError(error: unknown): WalletProblem {
  if (isToldByANode(error)) return { kind: NOT_ENOUGH_RE.test(error.message) ? 'not_enough' : 'failed' };
  const kind = error instanceof NotSentError ? KIND_OF_REASON[error.reason] : undefined;
  return kind === undefined ? readWords(error) : { kind };
}
