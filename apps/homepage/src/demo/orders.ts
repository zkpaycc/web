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

/** The checkout opens in the same tab, so the order has to survive leaving the page. */
export function saveOrder(order: Order): void {
  try {
    sessionStorage.setItem(KEY_PREFIX + order.reference, JSON.stringify(order));
  } catch {
    // Without storage, the shop just doesn't know the order when the customer comes back.
  }
}

export function readOrder(reference: string): Order | undefined {
  try {
    const order: unknown = JSON.parse(sessionStorage.getItem(KEY_PREFIX + reference) ?? 'null');
    return isOrder(order) ? order : undefined;
  } catch {
    return undefined;
  }
}

export type ReturnParam = 'order' | 'cancelled';

export function returnUrl(origin: string, param: ReturnParam, reference: string): string {
  return `${origin}/demo?${new URLSearchParams({ [param]: reference }).toString()}`;
}

/** The order the customer comes back with from the checkout, paid or cancelled. */
export function readReturn(search: string): { readonly order: Order; readonly isCancelled: boolean } | undefined {
  const params = new URLSearchParams(search);
  const cancelled = params.get('cancelled');
  const order = readOrder(params.get('order') ?? cancelled ?? '');
  return order && { order, isCancelled: cancelled !== null };
}
