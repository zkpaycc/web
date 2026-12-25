import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '../error-message.ts';

export interface Action<Args extends readonly unknown[]> {
  /** Does nothing while the last run is still busy. */
  readonly run: (...args: Args) => void;
  readonly busy: boolean;
  readonly error: string | undefined;
}

interface Progress {
  readonly busy: boolean;
  readonly error?: string;
}

/** One thing that a person starts with a button. It cannot run twice at the same time. */
export function useAction<Args extends readonly unknown[]>(
  perform: (...args: Args) => Promise<void>,
): Action<Args> {
  const [{ busy, error }, setProgress] = useState<Progress>({ busy: false });
  const latest = useRef(perform);
  const isRunning = useRef(false);

  useEffect(() => {
    latest.current = perform;
  });

  const run = useCallback((...args: Args) => {
    if (isRunning.current) return;
    isRunning.current = true;
    setProgress({ busy: true });
    void finished(() => latest.current(...args)).then((end) => {
      isRunning.current = false;
      setProgress(end);
    });
  }, []);

  return { run, busy, error };
}

async function finished(perform: () => Promise<void>): Promise<Progress> {
  try {
    await perform();
    return { busy: false };
  } catch (error) {
    return { busy: false, error: messageOf(error) };
  }
}
