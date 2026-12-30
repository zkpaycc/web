// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { browserWindow, iconOf } from './discovery.ts';
import { getEip6963WalletStore, subscribeEip6963Wallets } from './evm/wallets.ts';
import { getSolanaWalletStore, subscribeSolanaWallets } from './solana/wallets.ts';
import { createWalletStore } from './store.ts';
import { getSuiWalletStore, subscribeSuiWallets } from './sui/wallets.ts';

describe('createWalletStore', () => {
  it('starts on the first subscriber, shares the source, keeps snapshot identity, and stops on the last unsubscribe', () => {
    let emitWallets: (wallets: readonly string[]) => void = () => undefined;
    const stop = vi.fn();
    const start = vi.fn((emit: (wallets: readonly string[]) => void) => {
      emitWallets = emit;
      emit(['Alpha']);
      return stop;
    });
    const store = createWalletStore(start);
    const firstListener = vi.fn();
    const secondListener = vi.fn();

    const stopFirst = store.subscribe(firstListener);
    const initialSnapshot = store.getSnapshot();
    expect(start).toHaveBeenCalledOnce();
    expect(initialSnapshot).toEqual(['Alpha']);
    expect(Object.isFrozen(initialSnapshot)).toBe(true);
    expect(firstListener).not.toHaveBeenCalled();

    const stopSecond = store.subscribe(secondListener);
    expect(start).toHaveBeenCalledOnce();

    emitWallets(['Alpha']);
    expect(store.getSnapshot()).toBe(initialSnapshot);
    expect(firstListener).not.toHaveBeenCalled();
    expect(secondListener).not.toHaveBeenCalled();

    emitWallets(['Alpha', 'Beta']);
    const updatedSnapshot = store.getSnapshot();
    expect(updatedSnapshot).toEqual(['Alpha', 'Beta']);
    expect(updatedSnapshot).not.toBe(initialSnapshot);
    expect(firstListener).toHaveBeenCalledOnce();
    expect(secondListener).toHaveBeenCalledOnce();

    stopFirst();
    expect(stop).not.toHaveBeenCalled();
    stopSecond();
    expect(stop).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toEqual([]);
  });

  it('reads imperatively without leaving listeners behind when idle', () => {
    const stop = vi.fn();
    const store = createWalletStore<string>((emit) => {
      emit(['Alpha']);
      return stop;
    });

    expect(store.read()).toEqual(['Alpha']);
    expect(stop).toHaveBeenCalledOnce();
    expect(store.getSnapshot()).toEqual([]);
  });

  it('reuses the live snapshot and invokes request() when reading imperatively while already subscribed', () => {
    const stop = vi.fn();
    let emitWallets: (wallets: readonly string[]) => void = () => undefined;
    const request = vi.fn(() => {
      emitWallets(['Alpha', 'Beta']);
    });
    const start = vi.fn((emit: (wallets: readonly string[]) => void) => {
      emitWallets = emit;
      emit(['Alpha']);
      return { stop, request };
    });
    const store = createWalletStore(start);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    expect(store.read()).toEqual(['Alpha', 'Beta']);
    expect(start).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();

    unsubscribe();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('returns an empty no-op store outside a browser window', () => {
    const start = vi.fn(() => () => undefined);
    vi.stubGlobal('window', undefined);
    try {
      const store = createWalletStore(start);

      expect(store.read()).toEqual([]);
      expect(store.getSnapshot()).toEqual([]);
      store.subscribe(() => undefined)();
      expect(start).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('discovery helpers', () => {
  it('accepts only data:image/ icons', () => {
    expect(iconOf('data:image/svg+xml;base64,AA==')).toEqual({ icon: 'data:image/svg+xml;base64,AA==' });
    expect(iconOf('https://wallet.example.test/icon.png')).toEqual({});
    expect(iconOf(undefined)).toEqual({});
  });

  it('returns the current window in a browser environment', () => {
    expect(browserWindow()).toBe(window);
  });
});

describe('looking for wallets outside of a page', () => {
  it('returns empty stores when given no window', () => {
    vi.stubGlobal('window', undefined);
    try {
      expect(getEip6963WalletStore().read()).toEqual([]);
      expect(getSolanaWalletStore().read()).toEqual([]);
      expect(getSuiWalletStore().read()).toEqual([]);
      for (const subscribe of [subscribeEip6963Wallets, subscribeSolanaWallets, subscribeSuiWallets]) {
        const onWallets = vi.fn();
        subscribe(onWallets)();
        expect(onWallets).not.toHaveBeenCalled();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
