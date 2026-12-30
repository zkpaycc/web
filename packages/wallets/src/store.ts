import { browserWindow } from './discovery.ts';

export interface WalletStore<Wallet> {
  readonly subscribe: (onStoreChange: () => void) => () => void;
  readonly getSnapshot: () => readonly Wallet[];
  /** Imperative read for non-React callers; refreshes an active source in place or activates briefly and releases. */
  readonly read: () => readonly Wallet[];
}

export interface WalletSourceHandle {
  readonly stop: () => void;
  readonly request?: () => void;
}

const EMPTY: readonly never[] = Object.freeze([]);

const EMPTY_STORE: WalletStore<never> = Object.freeze({
  subscribe: () => () => undefined,
  getSnapshot: () => EMPTY,
  read: () => EMPTY,
});

function sameList<Wallet>(current: readonly Wallet[], next: readonly Wallet[]): boolean {
  return current.length === next.length && next.every((wallet, index) => wallet === current[index]);
}

function toHandle(result: (() => void) | WalletSourceHandle): WalletSourceHandle {
  return typeof result === 'function' ? { stop: result } : result;
}

export function createWalletStore<Wallet>(
  start: (emit: (wallets: readonly Wallet[]) => void, win: Window) => (() => void) | WalletSourceHandle,
  win: Window | undefined = browserWindow(),
): WalletStore<Wallet> {
  if (win === undefined) return EMPTY_STORE;

  const listeners = new Set<() => void>();
  let snapshot: readonly Wallet[] = EMPTY;
  let activeSource: WalletSourceHandle | undefined;
  let isStarting = false;

  const emit = (next: readonly Wallet[]): void => {
    if (sameList(snapshot, next)) return;
    snapshot = next.length === 0 ? EMPTY : Object.freeze([...next]);
    if (isStarting) return;
    for (const listener of listeners) listener();
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    if (activeSource === undefined) {
      isStarting = true;
      try {
        activeSource = toHandle(start(emit, win));
      } catch (error) {
        listeners.delete(listener);
        snapshot = EMPTY;
        throw error;
      } finally {
        isStarting = false;
      }
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        const source = activeSource;
        activeSource = undefined;
        snapshot = EMPTY;
        source?.stop();
      }
    };
  };

  const read = (): readonly Wallet[] => {
    if (activeSource !== undefined) {
      activeSource.request?.();
      return snapshot;
    }
    const unsubscribe = subscribe(() => undefined);
    try {
      return snapshot;
    } finally {
      unsubscribe();
    }
  };

  return {
    subscribe,
    getSnapshot: () => snapshot,
    read,
  };
}

export function memoizeStorePerWindow<Wallet>(
  factory: (win: Window) => WalletStore<Wallet>,
): (win?: Window) => WalletStore<Wallet> {
  const stores = new WeakMap<Window, WalletStore<Wallet>>();
  return (win = browserWindow()) => {
    if (win === undefined) return EMPTY_STORE;
    let store = stores.get(win);
    if (store === undefined) {
      store = factory(win);
      stores.set(win, store);
    }
    return store;
  };
}
