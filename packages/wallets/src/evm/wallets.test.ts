// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { announceEvmWallet, installEvmWallet } from '../../test/browser.ts';
import { evmTestWallet } from '../../test/evm-wallet.ts';
import type { DetectedEvmWallet } from './types.ts';
import {
  connectEvmWallet,
  discoverEip6963Wallets,
  getConnectedEvmWallet,
  subscribeEip6963Wallets,
  watchEvmWalletEvents,
} from './wallets.ts';

const ADDRESS = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

function namesOf(wallets: readonly DetectedEvmWallet[]): readonly string[] {
  return wallets.map(({ name }) => name);
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the EVM wallets of a browser', () => {
  it('are the ones that announce themselves', () => {
    const provider = evmTestWallet();
    installEvmWallet(provider, { uuid: 'rabby-1', name: 'Rabby Wallet', rdns: 'io.rabby', icon: 'data:image/png;base64,AA==' });

    expect(discoverEip6963Wallets()).toEqual([
      {
        family: 'eip155',
        id: 'rabby-1',
        name: 'Rabby Wallet',
        rdns: 'io.rabby',
        icon: 'data:image/png;base64,AA==',
        provider,
      },
    ]);
  });

  it.each([
    ['MetaMask', { isMetaMask: true }],
    ['Browser Wallet', {}],
  ])('include %s when it only sets window.ethereum', (name, facts) => {
    vi.stubGlobal('ethereum', { ...evmTestWallet(), ...facts });

    expect(namesOf(discoverEip6963Wallets())).toEqual([name]);
  });

  it('leave out window.ethereum when a wallet has announced itself', () => {
    vi.stubGlobal('ethereum', evmTestWallet());
    installEvmWallet(evmTestWallet(), { name: 'Rabby Wallet' });

    expect(namesOf(discoverEip6963Wallets())).toEqual(['Rabby Wallet']);
  });

  it('include one that starts after the page, for as long as someone listens', () => {
    const onWallets = vi.fn<(wallets: readonly DetectedEvmWallet[]) => void>();
    const stop = subscribeEip6963Wallets(onWallets);

    announceEvmWallet(evmTestWallet(), { uuid: 'late', name: 'Late Wallet' });
    stop();
    announceEvmWallet(evmTestWallet(), { uuid: 'too-late', name: 'Too Late Wallet' });

    expect(onWallets.mock.calls.map(([wallets]) => namesOf(wallets))).toEqual([[], ['Late Wallet']]);
  });
});

describe('connecting an EVM wallet', () => {
  it('gives the account that the wallet opens and its network', async () => {
    const wallet = evmTestWallet({ accounts: [ADDRESS.toLowerCase()], chainId: () => 8453 });

    expect(await connectEvmWallet(wallet)).toEqual({ address: ADDRESS, chainId: 8453 });
  });

  it('fails when the wallet opens no account', async () => {
    await expect(connectEvmWallet(evmTestWallet())).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-account',
    });
  });

  it('fails when the wallet names no network', async () => {
    const wallet = evmTestWallet({ accounts: [ADDRESS], answers: { eth_chainId: () => 'mainnet' } });

    await expect(connectEvmWallet(wallet)).rejects.toMatchObject({ name: 'NotSentError', reason: 'other' });
  });

  it('tells when the user says no', async () => {
    const eth_requestAccounts = (): never => {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    };

    await expect(connectEvmWallet(evmTestWallet({ answers: { eth_requestAccounts } }))).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'declined',
      code: 4001,
    });
  });
});

describe('an EVM wallet that is connected already', () => {
  it('is found without asking the user', async () => {
    const wallet = evmTestWallet({ accounts: [ADDRESS.toLowerCase()] });

    expect(await getConnectedEvmWallet(wallet)).toEqual({ address: ADDRESS, chainId: 1 });
    expect(wallet.asked).not.toContain('eth_requestAccounts');
  });

  it.each([
    ['has no account open', () => []],
    ['answers with something else', () => 'locked'],
    [
      'throws',
      () => {
        throw new Error('Locked');
      },
    ],
  ])('is not one that %s', async (_case, eth_accounts) => {
    expect(await getConnectedEvmWallet(evmTestWallet({ answers: { eth_accounts } }))).toBeNull();
  });
});

describe('watching an EVM wallet', () => {
  const handlers = { onAccountsChanged: vi.fn(), onChainChanged: vi.fn(), onDisconnect: vi.fn() };

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('tells about accounts, networks and the end of the connection', () => {
    const wallet = evmTestWallet();
    watchEvmWalletEvents(wallet, handlers);

    wallet.emit('accountsChanged', [ADDRESS]);
    wallet.emit('chainChanged', '0x2105');
    wallet.emit('disconnect');

    expect(handlers.onAccountsChanged).toHaveBeenCalledExactlyOnceWith([ADDRESS]);
    expect(handlers.onChainChanged).toHaveBeenCalledExactlyOnceWith(8453);
    expect(handlers.onDisconnect).toHaveBeenCalledOnce();
  });

  it('says nothing about a network it can not read', () => {
    const wallet = evmTestWallet();
    watchEvmWalletEvents(wallet, handlers);

    wallet.emit('chainChanged', 'mainnet');

    expect(handlers.onChainChanged).not.toHaveBeenCalled();
  });

  it('ends without a listener left behind', () => {
    const wallet = evmTestWallet();

    watchEvmWalletEvents(wallet, handlers)();

    expect(wallet.listenerCount()).toBe(0);
  });

  it('does nothing with a wallet that has no events', () => {
    const provider = { request: () => Promise.resolve(null) };

    expect(watchEvmWalletEvents(provider, handlers)).not.toThrow();
  });
});
