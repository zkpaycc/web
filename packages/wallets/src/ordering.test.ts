import { describe, expect, it } from 'vitest';
import { orderWallets, walletPreferenceKey, type OrderableWallet } from './ordering.ts';

function wallet(overrides: Partial<OrderableWallet> & Pick<OrderableWallet, 'id' | 'name'>): OrderableWallet {
  return {
    preferenceKey: walletPreferenceKey({ name: overrides.name }),
    ...overrides,
  };
}

describe('walletPreferenceKey', () => {
  it('prefers normalized rdns and falls back to normalized name', () => {
    expect(walletPreferenceKey({ rdns: '  Com.Example.Wallet ', name: 'Ignored' })).toBe(
      'com.example.wallet',
    );
    expect(walletPreferenceKey({ rdns: '   ', name: '  Example Wallet  ' })).toBe('example wallet');
    expect(walletPreferenceKey({ name: 'Example Wallet' })).toBe('example wallet');
  });
});

describe('orderWallets', () => {
  it('orders strictly by connection state, recent preference, single-family specialization, name, then id', () => {
    const wallets: OrderableWallet[] = [
      wallet({ id: 'z', name: 'Zeta', isSingleFamily: false }),
      wallet({ id: 'a-2', name: 'Alpha', isSingleFamily: false }),
      wallet({ id: 'a-1', name: 'Alpha', isSingleFamily: false }),
      wallet({ id: 's', name: 'Single', isSingleFamily: true }),
      wallet({ id: 'r', name: 'Recent', isSingleFamily: false }),
      wallet({
        id: 'cw',
        name: 'Connected Wrong',
        connection: { isOnNetwork: false },
      }),
      wallet({
        id: 'co',
        name: 'Connected On',
        connection: { isOnNetwork: true },
      }),
    ];

    const ordered = orderWallets(wallets, { recentKey: '  RECENT ' });

    expect(ordered.map(({ id }) => id)).toEqual(['co', 'cw', 'r', 's', 'a-1', 'a-2', 'z']);
  });

  it('does not mutate the input array', () => {
    const wallets: OrderableWallet[] = [
      wallet({ id: '2', name: 'Beta' }),
      wallet({ id: '1', name: 'Alpha' }),
    ];

    const ordered = orderWallets(wallets);

    expect(wallets.map(({ id }) => id)).toEqual(['2', '1']);
    expect(ordered.map(({ id }) => id)).toEqual(['1', '2']);
  });
});
