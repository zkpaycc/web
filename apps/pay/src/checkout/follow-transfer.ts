import type { NodeAnswer, TxFacts } from '../tx-readers.ts';
import { createTimer } from './timer.ts';

const CHECK_EVERY_MS = 4_000;
const MAX_CHECK_EVERY_MS = 30_000;
export const LOST_AFTER_MS = 120_000;

export type TransferNews = 'on-its-way' | 'lost' | 'arrived' | 'failed';

export interface FollowedTransfer {
  readonly sentAt: number;
  readonly read: () => Promise<NodeAnswer<TxFacts>>;
}

export function followTransfer(
  { sentAt, read }: FollowedTransfer,
  report: (news: TransferNews) => void,
): () => void {
  const stopped = new AbortController();
  const nextCheck = createTimer();
  let heardAt = sentAt;

  const stop = (): void => {
    stopped.abort();
    nextCheck.clear();
  };

  const check = async (): Promise<void> => {
    nextCheck.clear();
    const facts = await read().catch(() => undefined);
    if (stopped.signal.aborted) return;
    if (facts?.outcome === 'succeeded' || facts?.outcome === 'failed') {
      stop();
      report(facts.outcome === 'succeeded' ? 'arrived' : 'failed');
      return;
    }
    const now = Date.now();
    if (facts) heardAt = now;
    report(now - heardAt < LOST_AFTER_MS ? 'on-its-way' : 'lost');
    if (!document.hidden) nextCheck.set(checkInterval(now - sentAt), () => void check());
  };

  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) nextCheck.clear();
      else void check();
    },
    { signal: stopped.signal },
  );
  void check();
  return stop;
}

function checkInterval(ageMs: number): number {
  return Math.min(MAX_CHECK_EVERY_MS, Math.max(CHECK_EVERY_MS, ageMs / 10));
}
