// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { installStandardWallets } from '../../test/browser.ts';
import { keyOf, someBytes } from '../../test/bytes.ts';
import { accountOn, standardTestWallet, type StandardTestWallet } from '../../test/standard-wallet.ts';
import { encodeBase58 } from './base58.ts';
import type { SolanaWalletAdapter } from './types.ts';
import { discoverSolanaWallets } from './wallets.ts';

const ACCOUNT = accountOn('solana:mainnet', keyOf(1));
const TRANSACTION = someBytes(100);

function solanaWallet(options: Partial<Parameters<typeof standardTestWallet>[0]> = {}): StandardTestWallet {
  return standardTestWallet({ name: 'Phantom', chains: ['solana:mainnet'], accounts: [ACCOUNT], ...options });
}

function adapterOf(wallet: StandardTestWallet): SolanaWalletAdapter {
  installStandardWallets(wallet);
  const adapter = discoverSolanaWallets().find(({ name }) => name === wallet.name);
  if (adapter === undefined) throw new Error(`${wallet.name} was not found`);
  return adapter;
}

describe('the Solana wallets of a browser', () => {
  it('are the ones that register for Solana', () => {
    const icon = 'data:image/svg+xml;base64,AA==';
    installStandardWallets(
      solanaWallet({ icon }),
      standardTestWallet({ name: 'Slush', chains: ['sui:mainnet'] }),
    );

    expect(discoverSolanaWallets()).toMatchObject([{ name: 'Phantom', icon }]);
  });

  it.each([
    [['legacy', 0], ['legacy', 0]],
    [['legacy'], ['legacy']],
    [['legacy', 0, 1], ['legacy', 0]],
  ])('take transactions of the versions %j', (supportedTransactionVersions, expected) => {
    const features = { 'solana:signTransaction': { supportedTransactionVersions, signTransaction: vi.fn() } };

    expect(adapterOf(solanaWallet({ features })).supportedTransactionVersions).toEqual(expected);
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

  it('fails to connect when it opens no account', async () => {
    await expect(adapterOf(solanaWallet({ accounts: [] })).connect()).rejects.toThrow('Phantom');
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
    expect(signAndSendTransaction).toHaveBeenCalledExactlyOnceWith({ account: ACCOUNT, transaction: TRANSACTION });
  });

  it('signs a text with its account', async () => {
    const signature = someBytes(64);
    const signMessage = vi.fn(() => Promise.resolve([{ signature }]));
    const adapter = adapterOf(solanaWallet({ features: { 'solana:signMessage': { signMessage } } }));
    const message = someBytes(10);

    expect(await adapter.signMessage?.(message)).toEqual({ signature });
    expect(signMessage).toHaveBeenCalledExactlyOnceWith({ account: ACCOUNT, message });
  });

  it.each([
    ['solana:signTransaction', 'signTransaction', { transaction: TRANSACTION }],
    ['solana:signAndSendTransaction', 'signAndSendTransaction', { transaction: TRANSACTION }],
    ['solana:signMessage', 'signMessage', TRANSACTION],
  ] as const)('fails when it returns nothing from %s', async (feature, method, input) => {
    const adapter = adapterOf(solanaWallet({ features: { [feature]: { [method]: () => Promise.resolve([]) } } }));

    await expect(adapter[method]?.(input as never)).rejects.toThrow('Phantom');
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
