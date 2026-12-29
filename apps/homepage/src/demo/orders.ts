import { isDetectedInFull, isPaid } from '@zkpay/sdk';

export interface Order {
  readonly reference: string;
  readonly paymentId: string;
  readonly item: string;
  readonly price: string;
  readonly network: string;
}

const KEY_PREFIX = 'zkpay.demo.order.';
const FIELDS = ['reference', 'paymentId', 'item', 'price', 'network'] as const satisfies readonly (keyof Order)[];

function isOrder(value: unknown): value is Order {
  return (
    typeof value === 'object' &&
    value !== null &&
    FIELDS.every((field) => typeof (value as Partial<Record<string, unknown>>)[field] === 'string')
  );
}

export function newReference(): string {
  return `order-${crypto.randomUUID().slice(0, 8)}`;
}

export function saveOrder(order: Order): void {
  try {
    sessionStorage.setItem(KEY_PREFIX + order.reference, JSON.stringify(order));
  } catch {
    // Without storage, the shop just doesn't know the order when the customer comes back.
  }
}

function readOrder(reference: string): Order | undefined {
  try {
    const order: unknown = JSON.parse(sessionStorage.getItem(KEY_PREFIX + reference) ?? 'null');
    return isOrder(order) ? order : undefined;
  } catch {
    return undefined;
  }
}

export function returnUrls(origin: string, reference: string) {
  const demo = `${origin}/demo`;
  return { returnUrl: `${demo}?order=${reference}`, cancelUrl: `${demo}?cancelled=${reference}` };
}

export type Stage = 'paying' | 'seen' | 'left' | 'returned';

export interface Visit {
  readonly order: Order;
  readonly stage: Stage;
}

export function readReturn(search: string): Visit | undefined {
  const params = new URLSearchParams(search);
  const cancelled = params.get('cancelled');
  const order = readOrder(params.get('order') ?? cancelled ?? '');
  return order && { order, stage: cancelled === null ? 'returned' : 'left' };
}

const UNPAID = {
  paying: { title: 'The checkout is open', text: 'Pay in the other window. This page changes when the money arrives.' },
  left: { title: 'You left the checkout', text: 'It stays open, and you can still pay.' },
};

type PaidSoFar = Parameters<typeof isDetectedInFull>[0];

export function describeOrder(stage: Stage, payment: PaidSoFar | undefined) {
  const isConfirmed = payment !== undefined && isPaid(payment);
  const isSeen = stage === 'seen' || (payment !== undefined && isDetectedInFull(payment));
  const isStillLoading = stage === 'returned' && payment === undefined;
  if (!isConfirmed && !isSeen && !isStillLoading) {
    return { ...UNPAID[stage === 'paying' ? 'paying' : 'left'], needsPayment: true };
  }
  return {
    title: 'Thank you for your order',
    text: isConfirmed
      ? 'The payment is confirmed, so the shop can ship it.'
      : 'The shop ships it when the payment is confirmed.',
    needsPayment: false,
  };
}
