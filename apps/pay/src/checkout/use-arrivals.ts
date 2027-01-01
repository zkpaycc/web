import type { Payment } from '@zkpay/sdk';
import { useState } from 'react';
import { sortTransfersNewestFirst, transferKey } from './TransferActivity.tsx';

type Transfer = Payment['transfers'][number];

export interface Arrivals {
  readonly newestFirst: readonly Transfer[];
  /** The transfers that came after the page opened. */
  readonly newKeys: ReadonlySet<string>;
  readonly hasNew: boolean;
}

export function useArrivals(live: Payment | null, received: bigint, receivedAtOpen: bigint | undefined): Arrivals {
  const newestFirst = live === null ? [] : sortTransfersNewestFirst(live.transfers);
  const keys = newestFirst.map(transferKey);
  const [keysAtOpen, setKeysAtOpen] = useState(live === null ? undefined : keys);
  if (live !== null && keysAtOpen === undefined) setKeysAtOpen(keys);
  const newKeys = new Set(keysAtOpen === undefined ? [] : keys.filter((key) => !keysAtOpen.includes(key)));
  const hasNew = newKeys.size > 0 || (receivedAtOpen !== undefined && received > receivedAtOpen);
  return { newestFirst, newKeys, hasNew };
}
