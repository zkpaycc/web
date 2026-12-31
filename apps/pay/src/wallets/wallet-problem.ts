import { NotSentError, SolanaNodeError, type NotSentReason } from '@zkpay/wallets';

export interface WalletProblem {
  readonly kind:
    | 'cancelled'
    | 'stayed'
    | 'not_enough'
    | 'too_small'
    | 'recipient_frozen'
    | 'changed'
    | 'failed';
  readonly detail?: string;
}

const KIND_OF_REASON: Readonly<Partial<Record<NotSentReason, WalletProblem['kind']>>> = {
  declined: 'cancelled',
  'wrong-network': 'stayed',
  'not-enough': 'not_enough',
  'too-small': 'too_small',
  'recipient-frozen': 'recipient_frozen',
  changed: 'changed',
};
const TOLD_BY_A_NODE: ReadonlySet<NotSentReason> = new Set(['refused', 'failed', 'expired', 'no-node']);

/** EIP-1193 */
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
