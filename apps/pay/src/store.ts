import { useSyncExternalStore } from 'react';

export interface Store<Value> {
  readonly getSnapshot: () => Value;
  readonly subscribe: (listener: () => void) => () => void;
}

export interface StoreControls<Value> {
  readonly get: () => Value;
  readonly set: (next: Value) => void;
  /** Whoever reads the store after this gets the error thrown, so that a component hands it to its error boundary. */
  readonly fail: (error: unknown) => void;
}

export type WritableStore<Value> = Store<Value> & Omit<StoreControls<Value>, 'get'>;

export function createWritableStore<Value>(initial: Value): WritableStore<Value> {
  const listeners = new Set<() => void>();
  let snapshot = initial;
  let failure: { readonly error: unknown } | undefined;
  const tellListeners = (): void => {
    for (const listener of [...listeners]) listener();
  };
  return {
    getSnapshot: () => {
      if (failure !== undefined) throw failure.error;
      return snapshot;
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set: (next) => {
      if (Object.is(next, snapshot)) return;
      snapshot = next;
      tellListeners();
    },
    fail: (error) => {
      failure = { error };
      tellListeners();
    },
  };
}

/** Runs `start` with the first subscriber, and what it returned when the last one leaves. */
export function whileSubscribed<Value>(store: Store<Value>, start: () => () => void): Store<Value> {
  let subscribers = 0;
  let stop: () => void = () => undefined;
  return {
    getSnapshot: store.getSnapshot,
    subscribe: (listener) => {
      const unsubscribe = store.subscribe(listener);
      subscribers += 1;
      if (subscribers === 1) stop = start();
      return () => {
        unsubscribe();
        subscribers -= 1;
        if (subscribers === 0) stop();
      };
    },
  };
}

export function createStore<Value>(
  initial: Value,
  start: (controls: StoreControls<Value>) => () => void,
): Store<Value> {
  const store = createWritableStore(initial);
  return whileSubscribed(store, () => {
    let isRunning = true;
    const stop = start({
      get: store.getSnapshot,
      set: (next) => {
        if (isRunning) store.set(next);
      },
      fail: (error) => {
        if (isRunning) store.fail(error);
      },
    });
    return () => {
      isRunning = false;
      stop();
    };
  });
}

export function useStore<Value>(store: Store<Value>): Value {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}
