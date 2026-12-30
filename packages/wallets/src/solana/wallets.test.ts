// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { installStandardWallets, registerStandardWallets } from '../../test/browser.ts';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { accountOn, standardTestWallet, type StandardTestWallet } from '../../test/standard-wallet.ts';
import { encodeBase58 } from './base58.ts';
import type { SolanaWalletAdapter } from './types.ts';
import {
  getSolanaWalletStore,
  solanaStandardChain,
  subscribeSolanaWallets,
  supportsSolanaWallet,
} from './wallets.ts';

const ACCOUNT = accountOn('solana:mainnet', keyOf(1));
const OTHER_ACCOUNT = accountOn('solana:mainnet', keyOf(2));
const SUI_ACCOUNT = accountOn('sui:mainnet', `0x${'0d'.repeat(32)}`);
const TRANSACTION = someBytes(100);

function solanaWallet(options: Partial<Parameters<typeof standardTestWallet>[0]> = {}): StandardTestWallet {
  return standardTestWallet({ name: 'Phantom', chains: ['solana:mainnet'], accounts: [ACCOUNT], ...options });
}

function adapterOf(wallet: StandardTestWallet): SolanaWalletAdapter {
  installStandardWallets(wallet);
  const adapter = getSolanaWalletStore()
    .read()
    .find(({ name }) => name === wallet.name);
  if (adapter === undefined) throw new Error(`${wallet.name} was not found`);
  return adapter;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Solana wallets of a browser', () => {
  it('are the ones that register for Solana', () => {
    const icon = 'data:image/svg+xml;base64,AA==';
    installStandardWallets(
      solanaWallet({ icon }),
      standardTestWallet({ name: 'Slush', chains: ['sui:mainnet'] }),
    );

    expect(getSolanaWalletStore().read()).toMatchObject([{ name: 'Phantom', icon }]);
  });

  it('are told as they come, each with the same adapter in every list', () => {
    const lists: (readonly SolanaWalletAdapter[])[] = [];
    onTestFinished(subscribeSolanaWallets((wallets) => lists.push(wallets)));

    registerStandardWallets(solanaWallet());
    registerStandardWallets(solanaWallet({ name: 'Solflare' }));

    expect(lists.map((wallets) => wallets.map(({ name }) => name))).toEqual([
      [],
      ['Phantom'],
      ['Phantom', 'Solflare'],
    ]);
    expect(lists[2]?.[0]).toBe(lists[1]?.[0]);
  });

  it('do not include window.solana, whose calls have another form', () => {
    vi.stubGlobal('solana', { isPhantom: true, connect: vi.fn(), signTransaction: vi.fn() });

    expect(getSolanaWalletStore().read()).toEqual([]);
  });

  it('exposes declared chains, single-family specialization, and capability filters', () => {
    const payOnly = adapterOf(
      solanaWallet({
        name: 'PayOnly',
        chains: ['solana:mainnet', 'solana:devnet'],
        features: { 'solana:signTransaction': { signTransaction: vi.fn() } },
      }),
    );
    const multiFamilySignOnly = adapterOf(
      solanaWallet({
        name: 'MultiSign',
        chains: ['solana:mainnet', 'sui:mainnet'],
        features: { 'solana:signMessage': { signMessage: vi.fn() } },
      }),
    );

    expect(solanaStandardChain(false)).toBe('solana:mainnet');
    expect(solanaStandardChain(true)).toBe('solana:devnet');
    expect(payOnly.chains).toEqual(['solana:mainnet', 'solana:devnet']);
    expect(payOnly.isSingleFamily).toBe(true);
    expect(payOnly.capabilities).toEqual({ canPay: true, canSignIn: false });
    expect(supportsSolanaWallet(payOnly, { purpose: 'pay', chain: 'solana:devnet' })).toBe(true);
    expect(supportsSolanaWallet(payOnly, { purpose: 'sign-in' })).toBe(false);

    expect(multiFamilySignOnly.chains).toEqual(['solana:mainnet']);
    expect(multiFamilySignOnly.isSingleFamily).toBe(false);
    expect(multiFamilySignOnly.capabilities).toEqual({ canPay: false, canSignIn: true });
    expect(supportsSolanaWallet(multiFamilySignOnly, { purpose: 'pay', chain: 'solana:mainnet' })).toBe(
      false,
    );
    expect(supportsSolanaWallet(multiFamilySignOnly, { purpose: 'sign-in' })).toBe(true);
    expect(supportsSolanaWallet(multiFamilySignOnly, { purpose: 'sign-in', chain: 'solana:devnet' })).toBe(
      false,
    );
  });

  it('show no icon that the page would have to load from elsewhere', () => {
    expect(adapterOf(solanaWallet({ icon: 'https://wallet.example.test/icon.png' }))).not.toHaveProperty(
      'icon',
    );
  });

  it.each([
    [
      ['legacy', 0],
      ['legacy', 0],
    ],
    [['legacy'], ['legacy']],
    [
      ['legacy', 0, 1],
      ['legacy', 0],
    ],
    [undefined, ['legacy']],
  ])('take transactions of the versions %j', (supportedTransactionVersions, expected) => {
    const features = { 'solana:signTransaction': { supportedTransactionVersions, signTransaction: vi.fn() } };

    expect(adapterOf(solanaWallet({ features })).supportedTransactionVersions).toEqual(expected);
  });

  it('take the versions that they can sign, also when they can send others', () => {
    const features = {
      'solana:signTransaction': { supportedTransactionVersions: ['legacy'], signTransaction: vi.fn() },
      'solana:signAndSendTransaction': {
        supportedTransactionVersions: ['legacy', 0],
        signAndSendTransaction: vi.fn(),
      },
    };

    expect(adapterOf(solanaWallet({ features })).supportedTransactionVersions).toEqual(['legacy']);
  });

  it('can only do what they say they can', () => {
    const adapter = adapterOf(solanaWallet());

    for (const ability of ['signMessage', 'signTransaction', 'signAndSendTransaction'] as const) {
      expect(adapter).not.toHaveProperty(ability);
    }
  });
});

describe('a Solana wallet', () => {
  it('gives the account that opens', async () => {
    const adapter = adapterOf(solanaWallet({ accounts: [], opens: () => Promise.resolve([ACCOUNT]) }));
    expect(adapter.publicKey).toBeNull();

    expect((await adapter.connect()).publicKey.toBase58()).toBe(ACCOUNT.address);
    expect(adapter.publicKey?.toBase58()).toBe(ACCOUNT.address);
  });

  it.each([
    ['no account', []],
    ['only an account of another family', [SUI_ACCOUNT]],
  ])('fails to connect when it opens %s', async (_case, accounts) => {
    await expect(adapterOf(solanaWallet({ accounts })).connect()).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-account',
    });
  });

  it('gives an account that is open already when it can not be asked for one', async () => {
    const adapter = adapterOf(solanaWallet({ features: { 'standard:connect': undefined } }));

    expect((await adapter.connect()).publicKey.toBase58()).toBe(ACCOUNT.address);
  });

  it('gives its own account when it has some of other families too', async () => {
    const adapter = adapterOf(solanaWallet({ accounts: [SUI_ACCOUNT, ACCOUNT] }));

    expect(adapter.publicKey?.toBase58()).toBe(ACCOUNT.address);
    expect((await adapter.connect()).publicKey.toBase58()).toBe(ACCOUNT.address);
  });

  it('follows the user to another account', () => {
    const wallet = solanaWallet();
    const adapter = adapterOf(wallet);

    wallet.moveTo([OTHER_ACCOUNT]);

    expect(adapter.publicKey?.toBase58()).toBe(OTHER_ACCOUNT.address);
  });

  it('signs a transaction with its account', async () => {
    const signedTransaction = someBytes(200);
    const signTransaction = vi.fn(() => Promise.resolve([{ signedTransaction }]));
    const adapter = adapterOf(solanaWallet({ features: { 'solana:signTransaction': { signTransaction } } }));

    const answer = await adapter.signTransaction?.({ transaction: TRANSACTION, chain: 'solana:devnet' });

    expect(answer).toEqual({ signedTransaction });
    expect(signTransaction).toHaveBeenCalledExactlyOnceWith({
      account: ACCOUNT,
      transaction: TRANSACTION,
      chain: 'solana:devnet',
    });
  });

  it('signs a transaction with the account that is asked for', async () => {
    const signTransaction = vi.fn(() => Promise.resolve([{ signedTransaction: TRANSACTION }]));
    const adapter = adapterOf(
      solanaWallet({
        accounts: [ACCOUNT, OTHER_ACCOUNT],
        features: { 'solana:signTransaction': { signTransaction } },
      }),
    );

    await adapter.signTransaction?.({ transaction: TRANSACTION, address: OTHER_ACCOUNT.address });

    expect(signTransaction).toHaveBeenCalledExactlyOnceWith({
      account: OTHER_ACCOUNT,
      transaction: TRANSACTION,
    });
  });

  it('signs nothing when it has not opened the account that is asked for', async () => {
    const signTransaction = vi.fn();
    const signAndSendTransaction = vi.fn();
    const adapter = adapterOf(
      solanaWallet({
        features: {
          'solana:signTransaction': { signTransaction },
          'solana:signAndSendTransaction': { signAndSendTransaction },
        },
      }),
    );
    const request = { transaction: TRANSACTION, address: OTHER_ACCOUNT.address };

    for (const ability of ['signTransaction', 'signAndSendTransaction'] as const) {
      await expect(adapter[ability]?.(request)).rejects.toMatchObject({
        name: 'NotSentError',
        reason: 'no-account',
      });
    }
    expect(signTransaction).not.toHaveBeenCalled();
    expect(signAndSendTransaction).not.toHaveBeenCalled();
  });

  it.each([
    ['bytes', someBytes(64)],
    ['base58', encodeBase58(someBytes(64))],
  ])('names a transaction that it sends in base58, also when it answers in %s', async (_form, signature) => {
    const signAndSendTransaction = vi.fn(() => Promise.resolve([{ signature }]));
    const adapter = adapterOf(
      solanaWallet({ features: { 'solana:signAndSendTransaction': { signAndSendTransaction } } }),
    );

    expect(await adapter.signAndSendTransaction?.({ transaction: TRANSACTION })).toEqual({
      signature: encodeBase58(someBytes(64)),
    });
    expect(signAndSendTransaction).toHaveBeenCalledExactlyOnceWith({
      account: ACCOUNT,
      transaction: TRANSACTION,
    });
  });

  it('signs a text with its account', async () => {
    const signature = someBytes(64);
    const signMessage = vi.fn(() => Promise.resolve([{ signature }]));
    const adapter = adapterOf(solanaWallet({ features: { 'solana:signMessage': { signMessage } } }));
    const message = someBytes(10);

    expect(await adapter.signMessage?.(message)).toEqual({ signature });
    expect(signMessage).toHaveBeenCalledExactlyOnceWith({ account: ACCOUNT, message });
  });

  it('signs a text with the account that it gave to the page, also after the user picked another one', async () => {
    const signMessage = vi.fn(() => Promise.resolve([{ signature: someBytes(64) }]));
    const wallet = solanaWallet({ features: { 'solana:signMessage': { signMessage } } });
    const adapter = adapterOf(wallet);
    await adapter.connect();

    wallet.moveTo([OTHER_ACCOUNT, ACCOUNT]);
    await adapter.signMessage?.(someBytes(10));

    expect(signMessage).toHaveBeenCalledExactlyOnceWith({ account: ACCOUNT, message: someBytes(10) });
  });

  it.each([
    ['solana:signMessage', 'signMessage', TRANSACTION],
    ['solana:signTransaction', 'signTransaction', { transaction: TRANSACTION }],
    ['solana:signAndSendTransaction', 'signAndSendTransaction', { transaction: TRANSACTION }],
  ] as const)('tells when the user says no to %s', async (feature, method, input) => {
    const refusal = Object.assign(new Error('User rejected the request.'), { code: 4001 });
    const adapter = adapterOf(
      solanaWallet({ features: { [feature]: { [method]: () => Promise.reject(refusal) } } }),
    );

    await expect(adapter[method]?.(input as never)).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'declined',
      code: 4001,
    });
  });

  it('has sent nothing when it fails to open the account that has to send', async () => {
    const signAndSendTransaction = vi.fn();
    const adapter = adapterOf(
      solanaWallet({
        accounts: [],
        opens: () => Promise.reject(new Error('Locked')),
        features: { 'solana:signAndSendTransaction': { signAndSendTransaction } },
      }),
    );

    await expect(adapter.signAndSendTransaction?.({ transaction: TRANSACTION })).rejects.toMatchObject({
      name: 'NotSentError',
      message: 'Locked',
    });
    expect(signAndSendTransaction).not.toHaveBeenCalled();
  });

  it('knows nothing about a transaction when it fails while it sends', async () => {
    const trouble = new Error('Internal error');
    const signAndSendTransaction = () => Promise.reject(trouble);
    const adapter = adapterOf(
      solanaWallet({ features: { 'solana:signAndSendTransaction': { signAndSendTransaction } } }),
    );

    await expect(adapter.signAndSendTransaction?.({ transaction: TRANSACTION })).rejects.toBe(trouble);
  });

  it.each([
    ['solana:signTransaction', 'signTransaction', { transaction: TRANSACTION }],
    ['solana:signAndSendTransaction', 'signAndSendTransaction', { transaction: TRANSACTION }],
    ['solana:signMessage', 'signMessage', TRANSACTION],
  ] as const)('fails when it returns nothing from %s', async (feature, method, input) => {
    const adapter = adapterOf(
      solanaWallet({ features: { [feature]: { [method]: () => Promise.resolve([]) } } }),
    );

    await expect(adapter[method]?.(input as never)).rejects.toThrow('Phantom');
  });

  it('tells which accounts are open whenever they change', () => {
    const wallet = solanaWallet();
    const onChange = vi.fn();
    const stop = adapterOf(wallet).watchAccounts?.(onChange);

    wallet.moveTo([SUI_ACCOUNT, OTHER_ACCOUNT]);
    wallet.tell({ features: {} });
    wallet.moveTo([]);
    stop?.();
    wallet.moveTo([ACCOUNT]);

    expect(onChange.mock.calls).toEqual([[[OTHER_ACCOUNT.address]], [[]]]);
  });

  it('can not be watched when it has no events', () => {
    const adapter = adapterOf(solanaWallet({ features: { 'standard:events': undefined } }));

    expect(adapter).not.toHaveProperty('watchAccounts');
  });

  it('forgets its account when it disconnects', async () => {
    const wallet = solanaWallet({
      features: {
        'standard:disconnect': {
          disconnect: () => {
            wallet.moveTo([]);
            return Promise.resolve();
          },
        },
      },
    });
    const adapter = adapterOf(wallet);

    await adapter.disconnect?.();

    expect(adapter.publicKey).toBeNull();
  });
});
