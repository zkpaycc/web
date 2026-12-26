import { describe, expect, it, vi } from 'vitest';
import { currentWallets } from './discovery.ts';
import { discoverEip6963Wallets, subscribeEip6963Wallets } from './evm/wallets.ts';
import { discoverSolanaWallets, subscribeSolanaWallets } from './solana/wallets.ts';
import { discoverSuiWallets, subscribeSuiWallets } from './sui/wallets.ts';

describe('asking once for the wallets', () => {
  it('gives the ones that are there and then stops listening', () => {
    const stop = vi.fn();
    const subscribe = (onWallets: (wallets: readonly string[]) => void) => {
      onWallets(['Phantom']);
      return stop;
    };

    expect(currentWallets(subscribe, undefined)).toEqual(['Phantom']);
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe('looking for wallets outside of a page', () => {
  it.each([discoverEip6963Wallets, discoverSolanaWallets, discoverSuiWallets])('finds none', (discover) => {
    expect(discover()).toEqual([]);
  });

  it.each([subscribeEip6963Wallets, subscribeSolanaWallets, subscribeSuiWallets])(
    'has nothing to tell',
    (subscribe) => {
      const onWallets = vi.fn();

      subscribe(onWallets)();

      expect(onWallets).not.toHaveBeenCalled();
    },
  );
});
