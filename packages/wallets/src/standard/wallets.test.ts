// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { installStandardWallets, registerStandardWallets } from '../../test/browser.ts';
import { standardTestWallet, type StandardTestWallet } from '../../test/standard-wallet.ts';
import { createStandardWalletStore } from './wallets.ts';

function solanaWallet(name: string): StandardTestWallet {
  return standardTestWallet({ name, chains: ['solana:mainnet'] });
}

describe('the Wallet Standard wallets of one family', () => {
  const store = createStandardWalletStore('solana', (wallet) => wallet)();
  let lists: (readonly string[])[];

  function subscribe(): () => void {
    lists = [];
    const noteList = (): void => {
      lists.push(store.getSnapshot().map(({ name }) => name));
    };
    const stop = store.subscribe(noteList);
    noteList();
    onTestFinished(stop);
    return stop;
  }

  it('are there at once when they were in the browser before the page', () => {
    installStandardWallets(solanaWallet('Phantom'));
    installStandardWallets(solanaWallet('Solflare'));

    subscribe();

    expect(lists).toEqual([['Phantom', 'Solflare']]);
  });

  it('are an empty list when there are none', () => {
    subscribe();

    expect(lists).toEqual([[]]);
  });

  it('come one by one when they start after the page, and can leave again', () => {
    subscribe();

    registerStandardWallets(solanaWallet('Phantom'));
    const removeSolflare = registerStandardWallets(solanaWallet('Solflare'));
    removeSolflare();

    expect(lists).toEqual([[], ['Phantom'], ['Phantom', 'Solflare'], ['Phantom']]);
  });

  it('are not told any more after the end, not even by a wallet that kept its way in', () => {
    const stop = subscribe();
    const remove = registerStandardWallets(solanaWallet('Phantom'));
    registerStandardWallets(solanaWallet('Solflare'));
    lists = [];

    stop();
    remove();
    registerStandardWallets(solanaWallet('Backpack'));

    expect(lists).toEqual([]);
    expect(store.getSnapshot()).toEqual([]);
  });

  it('can not come in any more after the end', () => {
    const comeIn = vi.fn();
    const stop = subscribe();

    stop();
    window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: comeIn }));

    expect(comeIn).not.toHaveBeenCalled();
  });

  it('leave out the wallets of other families', () => {
    installStandardWallets(standardTestWallet({ name: 'Slush', chains: ['sui:mainnet'] }));

    subscribe();
    registerStandardWallets(standardTestWallet({ name: 'Suiet', chains: ['sui:mainnet'] }));

    expect(lists).toEqual([[]]);
  });

  it('are found when the same extension registers another family under the same name', () => {
    installStandardWallets(
      solanaWallet('Phantom'),
      standardTestWallet({ name: 'Phantom', chains: ['bitcoin:mainnet'] }),
    );

    subscribe();

    expect(lists.at(-1)).toEqual(['Phantom']);
  });

  it('have one entry per name, the last that registered', () => {
    const [first, last] = [solanaWallet('Phantom'), solanaWallet('phantom')];
    installStandardWallets(first, last);

    subscribe();

    expect(store.getSnapshot()).toEqual([last]);
  });

  it.each([
    ['nothing', undefined],
    ['a text', 'Phantom'],
    ['a wallet without a name', { chains: ['solana:mainnet'], accounts: [], features: {} }],
    ['a wallet without chains', { name: 'Phantom', accounts: [], features: {} }],
    ['a wallet without accounts', { name: 'Phantom', chains: ['solana:mainnet'], features: {} }],
    ['a wallet without features', { name: 'Phantom', chains: ['solana:mainnet'], accounts: [] }],
  ])('are not harmed by an extension that registers %s', (_case, wallet) => {
    subscribe();

    registerStandardWallets(wallet, solanaWallet('Solflare'));

    expect(lists.at(-1)).toEqual(['Solflare']);
  });

  it('hands extensions a frozen register API and isolates malformed or throwing callbacks', () => {
    let receivedApi: object | undefined;
    const onAppReady = (event: Event): void => {
      receivedApi = (event as CustomEvent<object>).detail;
    };
    window.addEventListener('wallet-standard:app-ready', onAppReady);
    onTestFinished(() => {
      window.removeEventListener('wallet-standard:app-ready', onAppReady);
    });

    subscribe();
    expect(Object.isFrozen(receivedApi)).toBe(true);

    window.dispatchEvent(new CustomEvent('wallet-standard:register-wallet', { detail: 'not-a-fn' }));
    window.dispatchEvent(
      new CustomEvent('wallet-standard:register-wallet', {
        detail: () => {
          throw new Error('broken extension');
        },
      }),
    );
    registerStandardWallets(solanaWallet('Solflare'));

    expect(lists.at(-1)).toEqual(['Solflare']);
  });

  it('drains legacy navigator.wallets callback queues safely', () => {
    const legacyWallet = solanaWallet('Legacy Wallet');
    const original = Object.getOwnPropertyDescriptor(window.navigator, 'wallets');
    Object.defineProperty(window.navigator, 'wallets', {
      configurable: true,
      value: [
        'ignored',
        () => {
          throw new Error('bad legacy entry');
        },
        ({ register }: { readonly register: (w: unknown) => void }) => {
          register(legacyWallet);
        },
      ],
    });
    onTestFinished(() => {
      if (original === undefined) delete (window.navigator as { wallets?: unknown }).wallets;
      else Object.defineProperty(window.navigator, 'wallets', original);
    });

    expect(store.read().map(({ name }) => name)).toEqual(['Legacy Wallet']);
  });
});
