// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { WalletStandardAccount, WalletStandardWallet } from '@zkpay/wallets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SUI_DEST } from '../../test/chain-fixtures.ts';
import { SOLANA, SOLANA_DEVNET, SUI, mint } from '../../test/payments.ts';
import { SUI_TESTNET_PAYMENT } from '../../test/testnet-payments.ts';
import {
  evmWallet,
  installEvmWallet,
  installStandardWallet,
  registerStandardWalletLater,
  solanaWallet,
  suiWallet,
} from '../../test/wallets.ts';
import { readPaymentTerms, type PaymentTerms } from '../pipeline.ts';
import { readLastWallet, rememberWallet, useBrowserWallets } from './browser-wallets.ts';

function termsFromId(id: string): PaymentTerms {
  const reading = readPaymentTerms(id);
  if (!reading.ok) throw new Error('expected valid payment terms');
  return reading.terms;
}

async function termsFor(options: Parameters<typeof mint>[0]): Promise<PaymentTerms> {
  const minted = await mint(options);
  return termsFromId(minted.id);
}

function eventedSuiWallet(name: string, initialAccounts: readonly WalletStandardAccount[]) {
  let current = initialAccounts;
  const listeners = new Set<(change: { readonly accounts?: readonly WalletStandardAccount[] }) => void>();
  const wallet: WalletStandardWallet = {
    name,
    chains: ['sui:testnet'],
    get accounts() {
      return current;
    },
    features: {
      'standard:connect': {
        connect: () => Promise.resolve({ accounts: current }),
      },
      'standard:events': {
        on: (_event: 'change', listener: (change: { readonly accounts?: readonly WalletStandardAccount[] }) => void) => {
          listeners.add(listener);
          return () => {
            listeners.delete(listener);
          };
        },
      },
      'sui:signAndExecuteTransaction': {
        signAndExecuteTransaction: () => Promise.resolve({ digest: 'SuiDigest1' }),
      },
    },
  };
  return {
    wallet,
    emitAccounts(next: readonly WalletStandardAccount[]) {
      current = next;
      for (const listener of listeners) listener({ accounts: next });
    },
  };
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useBrowserWallets', () => {
  it('picks up late-registering Sui wallets on testnet and skips incompatible wallets', () => {
    const terms = termsFromId(SUI_TESTNET_PAYMENT.id);
    const mainnetOnly = suiWallet('MainnetOnly', () => Promise.resolve({ digest: 'x' }), ['sui:mainnet']);
    const signInOnly: WalletStandardWallet = {
      name: 'SignInOnly',
      chains: ['sui:testnet'],
      accounts: [],
      features: {
        'standard:connect': { connect: () => Promise.resolve({ accounts: [] }) },
        'sui:signPersonalMessage': { signPersonalMessage: () => Promise.resolve({ signature: 'sig' }) },
      },
    };
    const otherFamily = solanaWallet('OtherFamily', () => Promise.resolve([]));
    installStandardWallet(mainnetOnly);
    installStandardWallet(signInOnly);
    installStandardWallet(otherFamily);

    const { result, unmount } = renderHook(() => useBrowserWallets(terms));
    expect(result.current).toEqual([]);

    const lateSui = suiWallet('LateSui', () => Promise.resolve({ digest: 'ok' }), ['sui:testnet']);
    let unregister: () => void = () => undefined;
    act(() => {
      unregister = registerStandardWalletLater(lateSui);
    });

    expect(result.current.map(({ name }) => name)).toEqual(['LateSui']);
    act(() => {
      unregister();
    });
    expect(result.current).toEqual([]);
    unmount();
  });

  it('picks up late-registering Solana wallets and skips mainnet-only wallets on devnet', async () => {
    const terms = await termsFor({ network: SOLANA_DEVNET });
    installStandardWallet(solanaWallet('MainnetSol', () => Promise.resolve([]), ['legacy', 0], ['solana:mainnet']));

    const { result, unmount } = renderHook(() => useBrowserWallets(terms));
    expect(result.current).toEqual([]);

    let unregister: () => void = () => undefined;
    act(() => {
      unregister = registerStandardWalletLater(
        solanaWallet('DevnetSol', () => Promise.resolve([]), ['legacy', 0], ['solana:devnet']),
      );
    });

    expect(result.current.map(({ name }) => name)).toEqual(['DevnetSol']);
    act(() => {
      unregister();
    });
    unmount();
  });

  it('isolates discovery events strictly per payment family', async () => {
    const dispatchSpy = vi.spyOn(window, 'dispatchEvent');
    const suiTerms = await termsFor({ network: SUI });
    const suiHook = renderHook(() => useBrowserWallets(suiTerms));
    const suiEvents = dispatchSpy.mock.calls.map(([event]) => event.type);
    expect(suiEvents).toContain('wallet-standard:app-ready');
    expect(suiEvents).not.toContain('eip6963:requestProvider');
    suiHook.unmount();

    dispatchSpy.mockClear();
    const evmTerms = await termsFor({});
    const evmHook = renderHook(() => useBrowserWallets(evmTerms));
    const evmEvents = dispatchSpy.mock.calls.map(([event]) => event.type);
    expect(evmEvents).toContain('eip6963:requestProvider');
    expect(evmEvents).not.toContain('wallet-standard:app-ready');
    evmHook.unmount();
  });

  it('tracks live account changes via watchAccounts and manual refresh', () => {
    const terms = termsFromId(SUI_TESTNET_PAYMENT.id);
    const account: WalletStandardAccount = {
      address: SUI_DEST,
      publicKey: new Uint8Array(32).fill(1),
      chains: ['sui:testnet'],
      features: [],
    };
    const sui = eventedSuiWallet('LiveSui', []);
    installStandardWallet(sui.wallet);

    const { result, unmount } = renderHook(() => useBrowserWallets(terms));
    expect(result.current[0]?.connection).toBeUndefined();

    act(() => {
      sui.emitAccounts([account]);
    });
    expect(result.current[0]?.connection).toEqual({ address: SUI_DEST, isOnNetwork: true });

    act(() => {
      sui.emitAccounts([]);
    });
    expect(result.current[0]?.connection).toBeUndefined();
    unmount();
  });

  it('orders wallets by connection, recent preference, single-family specialization, then name', async () => {
    const suiTerms = await termsFor({ network: SUI });
    const multiFamily: WalletStandardWallet = {
      name: 'AlphaMulti',
      chains: ['sui:mainnet', 'solana:mainnet'],
      accounts: [],
      features: {
        'standard:connect': { connect: () => Promise.resolve({ accounts: [] }) },
        'sui:signAndExecuteTransaction': { signAndExecuteTransaction: () => Promise.resolve({ digest: '1' }) },
      },
    };
    const singleBeta: WalletStandardWallet = {
      ...suiWallet('BetaSingle', () => Promise.resolve({ digest: '2' }), ['sui:mainnet']),
      accounts: [],
    };
    const singleAlpha: WalletStandardWallet = {
      ...suiWallet('AlphaSingle', () => Promise.resolve({ digest: '3' }), ['sui:mainnet']),
      accounts: [],
    };
    installStandardWallet(multiFamily);
    installStandardWallet(singleBeta);
    installStandardWallet(singleAlpha);

    const { result, unmount } = renderHook(() => useBrowserWallets(suiTerms));
    expect(result.current.map(({ name }) => name)).toEqual(['AlphaSingle', 'BetaSingle', 'AlphaMulti']);

    act(() => {
      rememberWallet('sui', 'alphamulti');
    });
    expect(readLastWallet('sui')).toBe('alphamulti');
    expect(result.current.map(({ name }) => name)).toEqual(['AlphaMulti', 'AlphaSingle', 'BetaSingle']);
    unmount();
  });

  it('remembers the preferred EVM wallet independently from other families', async () => {
    const evmTerms = await termsFor({});
    const stranger = {
      request: (asked: { readonly method: string }) =>
        asked.method === 'eth_accounts' ? Promise.resolve([]) : evmWallet(8453, () => '0x1').request(asked),
    };
    installEvmWallet('Alpha', stranger, 'com.alpha');
    installEvmWallet('Zeta', stranger, 'com.zeta');
    rememberWallet('evm-other', 'com.zeta');
    rememberWallet('eip155', 'com.zeta');

    const { result, unmount } = renderHook(() => useBrowserWallets(evmTerms));
    expect(result.current.map(({ name }) => name)).toEqual(['Zeta', 'Alpha']);
    unmount();

    const solTerms = await termsFor({ network: SOLANA });
    installStandardWallet(solanaWallet('AlphaSol', () => Promise.resolve([])));
    const solHook = renderHook(() => useBrowserWallets(solTerms));
    expect(solHook.result.current.map(({ name }) => name)).toEqual(['AlphaSol']);
    solHook.unmount();
  });
});
