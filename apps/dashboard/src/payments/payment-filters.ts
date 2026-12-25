import { encodeId, parse } from '@zkpay/core';
import { isKind, isPaymentStatus } from './wording.ts';

/** The filters of the payments list as they stand in the address bar. Days are the merchant's own. */
export interface PaymentFilters {
  readonly q: string;
  readonly status: string;
  readonly network: string;
  readonly kind: string;
  readonly created_from: string;
  /** This day is included. */
  readonly created_to: string;
}

export function readFilters(query: URLSearchParams): PaymentFilters {
  const valueOf = (name: keyof PaymentFilters): string => query.get(name) ?? '';
  return {
    q: valueOf('q'),
    status: valueOf('status'),
    network: valueOf('network'),
    kind: valueOf('kind'),
    created_from: valueOf('created_from'),
    created_to: valueOf('created_to'),
  };
}

/** The same filters in the words of the API, which counts moments and leaves out the last one. */
export function filtersForApi(filters: PaymentFilters) {
  const { q, status, network, kind, created_from: from, created_to: to } = filters;
  return {
    q,
    status: isPaymentStatus(status) ? status : undefined,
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
  /** The whole id was typed, so its page can open at once. */
  | { readonly kind: 'payment'; readonly id: string }
  | { readonly kind: 'text'; readonly q: string };

/** Reads what was typed into the search box. Throws when it is an id with a mistake in it. */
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
