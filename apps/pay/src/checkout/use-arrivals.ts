import type { Payment } from '@zkpay/sdk';
import { useState } from 'react';
import type { Transfer } from '../components/TransferEvent.tsx';
import { sortTransfersNewestFirst, transferKey } from './TransferActivity.tsx';

export interface Arrivals {
  readonly newestFirst: readonly Transfer[];
  /** The transfers that came after the page opened. */
  readonly newKeys: ReadonlySet<string>;
  readonly hasNew: boolean;
}

export function useFirstKnown<Value>(value: Value | undefined): Value | undefined {
  const [first, setFirst] = useState(value);
  if (first === undefined && value !== undefined) setFirst(value);
  return first;
}

export function useArrivals(live: Payment | null, received: bigint | undefined): Arrivals {
  const receivedAtOpen = useFirstKnown(received);
  const newestFirst = live === null ? [] : sortTransfersNewestFirst(live.transfers);
  const keys = newestFirst.map(transferKey);
  const keysAtOpen = useFirstKnown(live === null ? undefined : keys);
  const newKeys = new Set(keysAtOpen === undefined ? [] : keys.filter((key) => !keysAtOpen.includes(key)));
  const hasNew = newKeys.size > 0 || (received !== undefined && received > (receivedAtOpen ?? received));
  return { newestFirst, newKeys, hasNew };
}
