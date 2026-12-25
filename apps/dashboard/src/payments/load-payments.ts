import type { Snapshot } from '@zkpay/registry';
import type { ApiClient } from '../api/client.ts';
import type { Destination, Payment } from '../api/types.ts';
import { checkPayment, type PaymentCheck } from './payment-id.ts';

export interface CheckedPayment {
  readonly payment: Payment;
  readonly check: PaymentCheck;
}

export interface PaymentPage {
  readonly rows: readonly CheckedPayment[];
  readonly next: string | null;
}

export interface PaymentReader {
  readonly client: ApiClient;
  readonly destinations: readonly Destination[];
  readonly registry: Snapshot;
}

type Filters = NonNullable<
  NonNullable<Parameters<typeof ApiClient.prototype.get<'/v2/payments'>>[1]>['query']
>;

/** One page of payments. Each id is read here, and compared with what the API says about it. */
export async function loadPayments(
  { client, ...known }: PaymentReader,
  query: Filters,
  signal: AbortSignal,
): Promise<PaymentPage> {
  const { data, next_cursor: next } = await client.get('/v2/payments', { query, signal });
  return { rows: await Promise.all(data.map((payment) => checked(payment, known))), next };
}

export async function checked(
  payment: Payment,
  { destinations, registry }: Omit<PaymentReader, 'client'>,
): Promise<CheckedPayment> {
  return { payment, check: await checkPayment(payment, destinations, registry) };
}
