import { useCallback, useEffect, useState } from 'react';
import { listWatchEntries, type WatchEntry } from './watch-store.ts';

export interface WatchedPayments {
  readonly entries: readonly WatchEntry[] | undefined;
  readonly isUnavailable: boolean;
  readonly change: <Result>(apply: () => Promise<Result>) => Promise<Result | undefined>;
}

export function useWatchList(): WatchedPayments {
  const [entries, setEntries] = useState<readonly WatchEntry[]>();
  const [isUnavailable, setIsUnavailable] = useState(false);

  const change = useCallback(async <Result,>(apply: () => Promise<Result>): Promise<Result | undefined> => {
    try {
      const result = await apply();
      setEntries(await listWatchEntries());
      return result;
    } catch {
      setIsUnavailable(true);
      return undefined;
    }
  }, []);

  useEffect(() => {
    void change(() => Promise.resolve());
  }, [change]);

  return { entries, isUnavailable, change };
}
