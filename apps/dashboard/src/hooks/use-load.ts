import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '../error-message.ts';

export type Loadable<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'failed'; readonly message: string }
  | { readonly status: 'ready'; readonly data: T };

export interface Loading<T> {
  readonly state: Loadable<T>;
  /** Loads again. What is on screen stays there until the answer comes. */
  readonly reload: () => Promise<void>;
}

const LOADING = { status: 'loading' } as const;

/** Loads what `key` names, and again when the key changes. An answer for an older key is dropped. */
export function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Loading<T> {
  const [loaded, setLoaded] = useState<{ readonly key: string; readonly state: Loadable<T> }>({
    key,
    state: LOADING,
  });
  const latestLoad = useRef(load);
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    latestLoad.current = load;
  });

  const reload = useCallback(async () => {
    running.current?.abort();
    const { signal } = (running.current = new AbortController());
    const show = (state: Loadable<T>): void => {
      if (!signal.aborted) setLoaded({ key, state });
    };
    setLoaded((last) => (last.state.status === 'failed' ? { key, state: LOADING } : last));
    try {
      show({ status: 'ready', data: await latestLoad.current(signal) });
    } catch (error) {
      show({ status: 'failed', message: messageOf(error) });
    }
  }, [key]);

  useEffect(() => {
    void reload();
    return () => {
      running.current?.abort();
    };
  }, [reload]);

  return { state: loaded.key === key ? loaded.state : LOADING, reload };
}
