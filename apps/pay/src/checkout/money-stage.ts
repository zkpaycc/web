import type { Payment } from '@zkpay/sdk';
import type { PaymentProgress } from '../payment-progress.ts';
import { isDoneForPayer } from './fast-return.ts';

/** `short`: something arrived, but the payment still needs the payer or the seller. */
export type MoneyStage = 'none' | 'short' | 'on_its_way' | 'done';

export function stageOfOnePayment(live: Payment | null, { status, received, missing }: PaymentProgress): MoneyStage {
  if (live !== null && isDoneForPayer(live)) return 'done';
  if (received > 0n && missing === 0n) return 'on_its_way';
  return status === 'waiting' ? 'none' : 'short';
}
