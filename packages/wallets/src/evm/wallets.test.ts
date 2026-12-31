// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { announceEvmWallet, installEvmWallet } from '../../test/browser.ts';
import { evmTestWallet } from '../../test/evm-wallet.ts';
import type { DetectedEvmWallet } from './types.ts';
import {
  connectEvmWallet,
  getConnectedEvmWallet,
  getEip6963WalletStore,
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
    installEvmWallet(provider, {
      uuid: 'rabby-1',
      name: 'Rabby Wallet',
      rdns: 'io.rabby',
      icon: 'data:image/png;base64,AA==',
    });

    expect(getEip6963WalletStore().read()).toEqual([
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

  it('are there at once, all in one list, when they were in the browser before the page', () => {
    installEvmWallet(evmTestWallet(), { uuid: 'rabby-1', name: 'Rabby Wallet' });
    installEvmWallet(evmTestWallet(), { uuid: 'metamask-1', name: 'MetaMask' });
    const onWallets = vi.fn<(wallets: readonly DetectedEvmWallet[]) => void>();

    onTestFinished(subscribeEip6963Wallets(onWallets));

    expect(onWallets.mock.calls.map(([wallets]) => namesOf(wallets))).toEqual([['Rabby Wallet', 'MetaMask']]);
  });

  it.each([
    ['no icon', undefined],
    ['an empty icon', ''],
    ['an icon that would make the page load it from elsewhere', 'https://wallet.example.test/icon.png'],
  ])('may announce themselves with %s', (_case, icon) => {
    installEvmWallet(evmTestWallet(), { name: 'Plain Wallet', icon });

    const wallets = getEip6963WalletStore().read();

    expect(namesOf(wallets)).toEqual(['Plain Wallet']);
    expect(wallets[0]).not.toHaveProperty('icon');
  });

  it.each([
    ['nothing', undefined],
    ['a name without a provider', { info: { uuid: 'broken', name: 'Broken Wallet', rdns: 'test.broken' } }],
    ['a provider without a name', { provider: evmTestWallet() }],
    ['an empty uuid', { info: { uuid: '', name: 'Broken', rdns: 'test.broken' }, provider: evmTestWallet() }],
    ['a blank name', { info: { uuid: 'broken', name: '  ', rdns: 'test.broken' }, provider: evmTestWallet() }],
    ['a provider without request', { info: { uuid: 'broken', name: 'Broken', rdns: 'test.broken' }, provider: {} }],
  ])('are not harmed by an extension that announces %s', (_case, detail) => {
    const onWallets = vi.fn();
    onTestFinished(subscribeEip6963Wallets(onWallets));

    window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));

    expect(onWallets).toHaveBeenCalledExactlyOnceWith([]);
  });

  it('are told once, however often they announce themselves', () => {
    const provider = evmTestWallet();
    const onWallets = vi.fn();
    onTestFinished(subscribeEip6963Wallets(onWallets));
    announceEvmWallet(provider);
    onWallets.mockClear();

    announceEvmWallet(provider);

    expect(onWallets).not.toHaveBeenCalled();
  });

  it.each([
    ['Rabby', 'io.rabby', { isRabby: true, isMetaMask: true }],
    ['Base App', 'com.coinbase.wallet', { isCoinbaseWallet: true, isMetaMask: true }],
    ['Trust Wallet', 'com.trustwallet.app', { isTrust: true, isMetaMask: true }],
    ['Trust Wallet', 'com.trustwallet.app', { isTrustWallet: true, isMetaMask: true }],
    ['Phantom', 'app.phantom', { isPhantom: true, isMetaMask: true }],
    ['MetaMask', 'io.metamask', { isMetaMask: true }],
    ['Browser Wallet', 'injected.ethereum', {}],
  ])('include %s (%s) when it only sets window.ethereum', (name, rdns, facts) => {
    vi.stubGlobal('ethereum', { ...evmTestWallet(), ...facts });

    expect(getEip6963WalletStore().read()).toMatchObject([{ name, rdns }]);
  });

  it('re-requests EIP-6963 providers and reads injected wallets on ethereum#initialized', () => {
    const onWallets = vi.fn<(wallets: readonly DetectedEvmWallet[]) => void>();
    const onRequest = vi.fn();
    window.addEventListener('eip6963:requestProvider', onRequest);
    const stop = subscribeEip6963Wallets(onWallets);
    onTestFinished(() => {
      stop();
      window.removeEventListener('eip6963:requestProvider', onRequest);
    });
    onRequest.mockClear();

    vi.stubGlobal('ethereum', { ...evmTestWallet(), isCoinbaseWallet: true, isMetaMask: true });
    window.dispatchEvent(new Event('ethereum#initialized'));

    expect(onRequest).toHaveBeenCalledOnce();
    expect(onWallets.mock.calls.at(-1)?.[0]).toMatchObject([
      { name: 'Base App', rdns: 'com.coinbase.wallet' },
    ]);

    stop();
    onRequest.mockClear();
    window.dispatchEvent(new Event('ethereum#initialized'));
    expect(onRequest).not.toHaveBeenCalled();
  });

  it('leave out window.ethereum when a wallet has announced itself', () => {
    vi.stubGlobal('ethereum', evmTestWallet());
    installEvmWallet(evmTestWallet(), { name: 'Rabby Wallet' });

    expect(namesOf(getEip6963WalletStore().read())).toEqual(['Rabby Wallet']);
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

    await expect(connectEvmWallet(evmTestWallet({ answers: { eth_requestAccounts } }))).rejects.toMatchObject(
      {
        name: 'NotSentError',
        reason: 'declined',
        code: 4001,
      },
    );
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
