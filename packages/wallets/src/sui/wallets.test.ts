// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { installStandardWallets } from '../../test/browser.ts';
import { someBytes } from '../../test/bytes.ts';
import { accountOn, standardTestWallet, type StandardTestWallet } from '../../test/standard-wallet.ts';
import type { SuiWalletAdapter } from './types.ts';
import { discoverSuiWallets } from './wallets.ts';

const ACCOUNT = accountOn('sui:mainnet', `0x${'0d'.repeat(32)}`);

function suiWallet(options: Partial<Parameters<typeof standardTestWallet>[0]> = {}): StandardTestWallet {
  return standardTestWallet({ name: 'Slush', chains: ['sui:mainnet'], accounts: [ACCOUNT], ...options });
}

function adapterOf(wallet: StandardTestWallet): SuiWalletAdapter {
  installStandardWallets(wallet);
  const adapter = discoverSuiWallets().find(({ name }) => name === wallet.name);
  if (adapter === undefined) throw new Error(`${wallet.name} was not found`);
  return adapter;
}

describe('the Sui wallets of a browser', () => {
  it('are the ones that register for Sui', () => {
    const icon = 'data:image/svg+xml;base64,AA==';
    installStandardWallets(
      suiWallet({ icon }),
      standardTestWallet({ name: 'Phantom', chains: ['solana:mainnet'] }),
    );

    expect(discoverSuiWallets()).toMatchObject([{ name: 'Slush', icon }]);
  });
});

describe('a Sui wallet', () => {
  it('gives the accounts that open', async () => {
    const adapter = adapterOf(suiWallet({ accounts: [], opens: () => Promise.resolve([ACCOUNT]) }));
    expect(adapter.accounts).toEqual([]);

    expect(await adapter.connect()).toEqual([{ address: ACCOUNT.address }]);
    expect(adapter.accounts).toEqual([{ address: ACCOUNT.address }]);
  });

  it('signs a text with the account that is asked for', async () => {
    const signPersonalMessage = vi.fn(() => Promise.resolve({ signature: 'SuiSignature', bytes: '' }));
    const adapter = adapterOf(suiWallet({ features: { 'sui:signPersonalMessage': { signPersonalMessage } } }));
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

  it('fails when it can not sign', async () => {
    const adapter = adapterOf(suiWallet());
    const { address } = ACCOUNT;

    await expect(adapter.signPersonalMessage({ message: someBytes(1), address })).rejects.toThrow('Slush');
    await expect(
      adapter.signAndExecuteTransaction({ transaction: {}, chain: 'sui:mainnet', address }),
    ).rejects.toThrow('Slush');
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
