import { EvmNetworkMismatchError, SolanaNodeError } from '@zkpay/wallets';

export interface WalletProblem {
  readonly kind: 'cancelled' | 'stayed' | 'not_enough' | 'changed' | 'failed';
  readonly detail?: string;
}

/** EIP-1193: the user rejected the request. */
const REJECTED_CODE = 4001;
const REJECTED_RE = /\b(?:reject|denied|declin|cancel)/i;
const NOT_ENOUGH_RE = /\binsufficient\b|\bnot enough\b/i;
const CHANGED_RE = /changed this payment/i;

function codeOf(error: unknown): unknown {
  return typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
}

function messageOf(error: unknown): string {
  const message = typeof error === 'object' && error !== null && 'message' in error ? error.message : error;
  return typeof message === 'string' ? message.trim() : '';
}

/** Wallets agree on one error code only, so the rest is read from their words. */
export function explainWalletError(error: unknown): WalletProblem {
  const detail = messageOf(error);
  if (error instanceof EvmNetworkMismatchError) return { kind: 'stayed' };
  if (error instanceof SolanaNodeError) return { kind: NOT_ENOUGH_RE.test(detail) ? 'not_enough' : 'failed' };
  if (codeOf(error) === REJECTED_CODE || REJECTED_RE.test(detail)) return { kind: 'cancelled' };
  if (NOT_ENOUGH_RE.test(detail)) return { kind: 'not_enough' };
  if (CHANGED_RE.test(detail)) return { kind: 'changed' };
  return detail === '' ? { kind: 'failed' } : { kind: 'failed', detail };
}
