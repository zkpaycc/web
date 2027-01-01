import type { Payment } from '@zkpay/sdk';
import type { Transfer } from '../components/TransferEvent.tsx';
import type { MoneyStage } from './money-stage.ts';
import { sortTransfersNewestFirst, transferKey } from './TransferActivity.tsx';
import { useFirstKnown } from './use-first-known.ts';

export interface Arrivals {
  readonly newestFirst: readonly Transfer[];
  readonly keysSinceOpen: ReadonlySet<string>;
  readonly hasNew: boolean;
  /** How far the money is that came to a channel since the page opened. */
  readonly stage: MoneyStage;
}

function useGrowth(amount: bigint | undefined): boolean {
  const atOpen = useFirstKnown(amount);
  return amount !== undefined && atOpen !== undefined && amount > atOpen;
}

export function useArrivals(live: Payment | null, received: bigint | undefined): Arrivals {
  const newestFirst = live === null ? [] : sortTransfersNewestFirst(live.transfers);
  const keys = newestFirst.map(transferKey);
  const keysAtOpen = useFirstKnown(live === null ? undefined : keys);
  const keysSinceOpen = new Set(keysAtOpen === undefined ? [] : keys.filter((key) => !keysAtOpen.includes(key)));

  const hasMoreMoney = useGrowth(received);
  const hasMoreConfirmed = useGrowth(live === null ? received : BigInt(live.received.confirmed));
  const hasNew = keysSinceOpen.size > 0 || hasMoreMoney;
  const isTooLittle = live?.exceptions.includes('below_minimum') === true;

  const stageOfNews = (): MoneyStage => {
    if (hasMoreConfirmed && !isTooLittle) return 'done';
    return hasMoreMoney && !isTooLittle ? 'on_its_way' : 'short';
  };
  return { newestFirst, keysSinceOpen, hasNew, stage: hasNew || hasMoreConfirmed ? stageOfNews() : 'none' };
}
