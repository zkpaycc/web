import { useEffect, useRef, useState } from 'react';
import { lookupTransaction, type TxLookupOptions, type TxLookupResult } from './tx-lookup.ts';

export interface TxLookup {
  readonly isLooking: boolean;
  readonly result: TxLookupResult | null;
  /** Resolves to undefined when the answer is no longer wanted. */
  readonly lookUp: (hash: string) => Promise<TxLookupResult | undefined>;
  readonly clear: () => void;
}

/** Looks up one transaction at a time, and drops an answer that comes after `clear`, another `lookUp` or unmounting. */
export function useTxLookup(options: TxLookupOptions): TxLookup {
  const [isLooking, setIsLooking] = useState(false);
  const [result, setResult] = useState<TxLookupResult | null>(null);
  const latest = useRef<symbol | null>(null);

  useEffect(
    () => () => {
      latest.current = null;
    },
    [],
  );

  const clear = (): void => {
    latest.current = null;
    setIsLooking(false);
    setResult(null);
  };

  const lookUp = async (hash: string): Promise<TxLookupResult | undefined> => {
    clear();
    const current = Symbol(hash);
    latest.current = current;
    setIsLooking(true);
    const answer = await lookupTransaction(hash, options);
    if (latest.current !== current) return undefined;
    setIsLooking(false);
    setResult(answer);
    return answer;
  };

  return { isLooking, result, lookUp, clear };
}
