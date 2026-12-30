// @vitest-environment jsdom
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { installStandardWallets, registerStandardWallets } from '../../test/browser.ts';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { accountOn, standardTestWallet, type StandardTestWallet } from '../../test/standard-wallet.ts';
import type { SuiWalletAdapter } from './types.ts';
import { getSuiWalletStore, subscribeSuiWallets, supportsSuiWallet } from './wallets.ts';

const ACCOUNT = accountOn('sui:mainnet', `0x${'0d'.repeat(32)}`);
const OTHER_ACCOUNT = accountOn('sui:mainnet', `0x${'0e'.repeat(32)}`);
const SOLANA_ACCOUNT = accountOn('solana:mainnet', keyOf(1));

function suiWallet(options: Partial<Parameters<typeof standardTestWallet>[0]> = {}): StandardTestWallet {
  return standardTestWallet({ name: 'Slush', chains: ['sui:mainnet'], accounts: [ACCOUNT], ...options });
}

function adapterOf(wallet: StandardTestWallet): SuiWalletAdapter {
  installStandardWallets(wallet);
  const adapter = getSuiWalletStore()
    .read()
    .find(({ name }) => name === wallet.name);
  if (adapter === undefined) throw new Error(`${wallet.name} was not found`);
  return adapter;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the Sui wallets of a browser', () => {
  it('are the ones that register for Sui', () => {
    const icon = 'data:image/svg+xml;base64,AA==';
    installStandardWallets(
      suiWallet({ icon }),
      standardTestWallet({ name: 'Phantom', chains: ['solana:mainnet'] }),
    );

    expect(getSuiWalletStore().read()).toMatchObject([{ name: 'Slush', icon }]);
  });

  it('are told as they come, each with the same adapter in every list', () => {
    const lists: (readonly SuiWalletAdapter[])[] = [];
    onTestFinished(subscribeSuiWallets((wallets) => lists.push(wallets)));

    registerStandardWallets(suiWallet());
    registerStandardWallets(suiWallet({ name: 'Suiet' }));

    expect(lists.map((wallets) => wallets.map(({ name }) => name))).toEqual([
      [],
      ['Slush'],
      ['Slush', 'Suiet'],
    ]);
    expect(lists[2]?.[0]).toBe(lists[1]?.[0]);
  });

  it('do not include window.suiWallet, whose calls have another form', () => {
    vi.stubGlobal('suiWallet', { connect: vi.fn(), signAndExecuteTransaction: vi.fn() });

    expect(getSuiWalletStore().read()).toEqual([]);
  });

  it('exposes declared chains, single-family specialization, and strict capability/chain guards', () => {
    const payMainnetOnly = adapterOf(
      suiWallet({
        name: 'MainnetPay',
        chains: ['sui:mainnet'],
        features: { 'sui:signAndExecuteTransaction': { signAndExecuteTransaction: vi.fn() } },
      }),
    );
    const multiFamilySignOnly = adapterOf(
      suiWallet({
        name: 'MultiSign',
        chains: ['sui:mainnet', 'sui:testnet', 'solana:mainnet'],
        features: { 'sui:signPersonalMessage': { signPersonalMessage: vi.fn() } },
      }),
    );

    expect(payMainnetOnly.chains).toEqual(['sui:mainnet']);
    expect(payMainnetOnly.isSingleFamily).toBe(true);
    expect(payMainnetOnly.capabilities).toEqual({ canPay: true, canSignIn: false });
    expect(supportsSuiWallet(payMainnetOnly, { purpose: 'pay', chain: 'sui:mainnet' })).toBe(true);
    expect(supportsSuiWallet(payMainnetOnly, { purpose: 'pay', chain: 'sui:testnet' })).toBe(false);
    expect(supportsSuiWallet(payMainnetOnly, { purpose: 'sign-in' })).toBe(false);

    expect(multiFamilySignOnly.chains).toEqual(['sui:mainnet', 'sui:testnet']);
    expect(multiFamilySignOnly.isSingleFamily).toBe(false);
    expect(multiFamilySignOnly.capabilities).toEqual({ canPay: false, canSignIn: true });
    expect(supportsSuiWallet(multiFamilySignOnly, { purpose: 'pay', chain: 'sui:testnet' })).toBe(false);
    expect(supportsSuiWallet(multiFamilySignOnly, { purpose: 'sign-in' })).toBe(true);
  });
});

describe('a Sui wallet', () => {
  it('gives the accounts that open', async () => {
    const adapter = adapterOf(suiWallet({ accounts: [], opens: () => Promise.resolve([ACCOUNT]) }));
    expect(adapter.accounts).toEqual([]);

    expect(await adapter.connect()).toEqual([{ address: ACCOUNT.address }]);
    expect(adapter.accounts).toEqual([{ address: ACCOUNT.address }]);
  });

  it('gives only its own accounts when it has some of other families too', async () => {
    const adapter = adapterOf(suiWallet({ accounts: [SOLANA_ACCOUNT, ACCOUNT] }));

    expect(adapter.accounts).toEqual([{ address: ACCOUNT.address }]);
    expect(await adapter.connect()).toEqual([{ address: ACCOUNT.address }]);
  });

  it('fails to connect when it opens no account', async () => {
    await expect(adapterOf(suiWallet({ accounts: [] })).connect()).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-account',
    });
  });

  it('follows the user to another account', () => {
    const wallet = suiWallet();
    const adapter = adapterOf(wallet);

    wallet.moveTo([OTHER_ACCOUNT]);

    expect(adapter.accounts).toEqual([{ address: OTHER_ACCOUNT.address }]);
  });

  it('signs a text with the account that is asked for', async () => {
    const signPersonalMessage = vi.fn(() => Promise.resolve({ signature: 'SuiSignature', bytes: '' }));
    const adapter = adapterOf(
      suiWallet({ features: { 'sui:signPersonalMessage': { signPersonalMessage } } }),
    );
    const message = someBytes(10);

    expect(await adapter.signPersonalMessage({ message, address: ACCOUNT.address })).toEqual({
      signature: 'SuiSignature',
    });
    expect(signPersonalMessage).toHaveBeenCalledExactlyOnceWith({ account: ACCOUNT, message });
  });

  it('sends a transaction from the account that is asked for', async () => {
    const signAndExecuteTransaction = vi.fn(() => Promise.resolve({ digest: 'SuiDigest', effects: '' }));
    const adapter = adapterOf(
      suiWallet({ features: { 'sui:signAndExecuteTransaction': { signAndExecuteTransaction } } }),
    );
    const request = { transaction: {}, chain: 'sui:testnet' };

    expect(await adapter.signAndExecuteTransaction({ ...request, address: ACCOUNT.address })).toEqual({
      digest: 'SuiDigest',
    });
    expect(signAndExecuteTransaction).toHaveBeenCalledExactlyOnceWith({ ...request, account: ACCOUNT });
  });

  it('opens itself once more for an account that is not open', async () => {
    const signPersonalMessage = vi.fn(() => Promise.resolve({ signature: 'SuiSignature' }));
    const adapter = adapterOf(
      suiWallet({
        opens: () => Promise.resolve([ACCOUNT, OTHER_ACCOUNT]),
        features: { 'sui:signPersonalMessage': { signPersonalMessage } },
      }),
    );
    const message = someBytes(10);

    await adapter.signPersonalMessage({
      message,
      address: OTHER_ACCOUNT.address.toUpperCase().replace('0X', '0x'),
    });

    expect(signPersonalMessage).toHaveBeenCalledExactlyOnceWith({ account: OTHER_ACCOUNT, message });
  });

  it('signs nothing when it has not opened the account that is asked for', async () => {
    const signPersonalMessage = vi.fn();
    const signAndExecuteTransaction = vi.fn();
    const adapter = adapterOf(
      suiWallet({
        features: {
          'sui:signPersonalMessage': { signPersonalMessage },
          'sui:signAndExecuteTransaction': { signAndExecuteTransaction },
        },
      }),
    );
    const { address } = OTHER_ACCOUNT;
    const noAccount = { name: 'NotSentError', reason: 'no-account' };

    await expect(adapter.signPersonalMessage({ message: someBytes(1), address })).rejects.toMatchObject(
      noAccount,
    );
    await expect(
      adapter.signAndExecuteTransaction({ transaction: {}, chain: 'sui:mainnet', address }),
    ).rejects.toMatchObject(noAccount);
    expect(signPersonalMessage).not.toHaveBeenCalled();
    expect(signAndExecuteTransaction).not.toHaveBeenCalled();
  });

  it('fails when it can not sign', async () => {
    const adapter = adapterOf(suiWallet());
    const { address } = ACCOUNT;
    const unsupported = { name: 'NotSentError', reason: 'unsupported' };

    await expect(adapter.signPersonalMessage({ message: someBytes(1), address })).rejects.toMatchObject(
      unsupported,
    );
    await expect(
      adapter.signAndExecuteTransaction({ transaction: {}, chain: 'sui:mainnet', address }),
    ).rejects.toMatchObject(unsupported);
  });

  it('tells when the user says no', async () => {
    const refusal = new Error('Rejected from user');
    const adapter = adapterOf(
      suiWallet({
        features: {
          'sui:signPersonalMessage': { signPersonalMessage: () => Promise.reject(refusal) },
          'sui:signAndExecuteTransaction': { signAndExecuteTransaction: () => Promise.reject(refusal) },
        },
      }),
    );
    const { address } = ACCOUNT;
    const declined = { name: 'NotSentError', reason: 'declined' };

    await expect(adapter.signPersonalMessage({ message: someBytes(1), address })).rejects.toMatchObject(
      declined,
    );
    await expect(
      adapter.signAndExecuteTransaction({ transaction: {}, chain: 'sui:mainnet', address }),
    ).rejects.toMatchObject(declined);
  });

  it('has sent nothing when it fails to open the account that has to send', async () => {
    const signAndExecuteTransaction = vi.fn();
    const adapter = adapterOf(
      suiWallet({
        accounts: [],
        opens: () => Promise.reject(new Error('Locked')),
        features: { 'sui:signAndExecuteTransaction': { signAndExecuteTransaction } },
      }),
    );
    const request = { transaction: {}, chain: 'sui:mainnet', address: ACCOUNT.address };

    await expect(adapter.signAndExecuteTransaction(request)).rejects.toMatchObject({
      name: 'NotSentError',
      message: 'Locked',
    });
    expect(signAndExecuteTransaction).not.toHaveBeenCalled();
  });

  it('knows nothing about a transaction when it fails while it sends', async () => {
    const trouble = new Error('Internal error');
    const signAndExecuteTransaction = () => Promise.reject(trouble);
    const adapter = adapterOf(
      suiWallet({ features: { 'sui:signAndExecuteTransaction': { signAndExecuteTransaction } } }),
    );
    const request = { transaction: {}, chain: 'sui:mainnet', address: ACCOUNT.address };

    await expect(adapter.signAndExecuteTransaction(request)).rejects.toBe(trouble);
  });

  it('tells which accounts are open whenever they change', () => {
    const wallet = suiWallet();
    const onChange = vi.fn();
    const stop = adapterOf(wallet).watchAccounts?.(onChange);

    wallet.moveTo([SOLANA_ACCOUNT, OTHER_ACCOUNT]);
    wallet.tell({ chains: [] });
    stop?.();
    wallet.moveTo([ACCOUNT]);

    expect(onChange.mock.calls).toEqual([[[OTHER_ACCOUNT.address]]]);
  });

  it('forgets its accounts when it disconnects', async () => {
    const wallet = suiWallet({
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

    expect(adapter.accounts).toEqual([]);
  });
});
