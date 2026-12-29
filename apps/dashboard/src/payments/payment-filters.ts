import { encodeId, parse } from '@zkpay/core';
import { isException, isKind, isPaymentStatus } from './wording.ts';

export interface PaymentFilters {
  readonly q: string;
  readonly status: string;
  readonly exception: string;
  readonly network: string;
  readonly kind: string;
  readonly created_from: string;
  /** The last day that is included, in the merchant's time zone. */
  readonly created_to: string;
}

export function readFilters(query: URLSearchParams): PaymentFilters {
  const valueOf = (name: keyof PaymentFilters): string => query.get(name) ?? '';
  return {
    q: valueOf('q'),
    status: valueOf('status'),
    exception: valueOf('exception'),
    network: valueOf('network'),
    kind: valueOf('kind'),
    created_from: valueOf('created_from'),
    created_to: valueOf('created_to'),
  };
}

export function filtersForApi(filters: PaymentFilters) {
  const { q, status, exception, network, kind, created_from: from, created_to: to } = filters;
  return {
    q,
    status: isPaymentStatus(status) ? status : undefined,
    exception: exception === 'any' ? ('any' as const) : isException(exception) ? exception : undefined,
    network,
    kind: isKind(kind) ? kind : undefined,
    created_from: startOfDay(from, 0),
    created_to: startOfDay(to, 1),
  };
}

function startOfDay(day: string, daysLater: number): string {
  const start = new Date(`${day}T00:00:00`);
  if (Number.isNaN(start.getTime())) return '';
  start.setDate(start.getDate() + daysLater);
  return start.toISOString();
}

export type Search =
  | { readonly kind: 'payment'; readonly id: string }
  | { readonly kind: 'text'; readonly q: string };

export function readSearch(typed: string): Search {
  const text = typed.trim();
  if (text === '') return { kind: 'text', q: '' };
  const parsed = parse(text);
  if (parsed.kind === 'id') return { kind: 'payment', id: encodeId(parsed.id.payload) };
  if (parsed.kind === 'error') {
    throw new Error('This payment id has a mistake in it. Copy it again.', { cause: parsed.error });
  }
  const items = parsed.kind === 'candidates' ? parsed.items : [];
  const paymentRef = items.find((item) => item.kind === 'paymentRef');
  return { kind: 'text', q: paymentRef?.ref ?? text };
}
