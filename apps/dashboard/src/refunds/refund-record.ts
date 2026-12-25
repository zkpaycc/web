import { useMemo, useSyncExternalStore } from 'react';

export interface Refund {
  readonly network: string;
  readonly asset: string;
  /** In the smallest unit. */
  readonly amount: string;
  readonly to: string;
}

/** What this browser knows about a refund until zkpay has saved it. */
export interface RefundRecord extends Refund {
  /** Missing from the moment the wallet is asked until it answers. */
  readonly txHash?: string;
}

const listeners = new Set<() => void>();

function keyOf(paymentId: string): string {
  return `zkpay.refund.${paymentId}`;
}

function storedText(paymentId: string): string | null {
  try {
    return localStorage.getItem(keyOf(paymentId));
  } catch {
    // A browser that blocks storage has no record, and `storeRefundRecord` can't start one there.
    return null;
  }
}

export function readRefundRecord(paymentId: string): RefundRecord | undefined {
  return parsed(storedText(paymentId));
}

function parsed(stored: string | null): RefundRecord | undefined {
  return stored === null ? undefined : (JSON.parse(stored) as RefundRecord);
}

/** Throws when the browser refuses to store it. */
export function storeRefundRecord(paymentId: string, record: RefundRecord): void {
  localStorage.setItem(keyOf(paymentId), JSON.stringify(record));
  tellAll();
}

export function clearRefundRecord(paymentId: string): void {
  localStorage.removeItem(keyOf(paymentId));
  tellAll();
}

function tellAll(): void {
  for (const changed of listeners) changed();
}

/** Other tabs tell through the browser's `storage` event. */
function subscribe(changed: () => void): () => void {
  listeners.add(changed);
  window.addEventListener('storage', changed);
  return () => {
    listeners.delete(changed);
    window.removeEventListener('storage', changed);
  };
}

export function useRefundRecord(paymentId: string): RefundRecord | undefined {
  const stored = useSyncExternalStore(subscribe, () => storedText(paymentId));
  return useMemo(() => parsed(stored), [stored]);
}
