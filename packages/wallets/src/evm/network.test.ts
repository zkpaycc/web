import { beforeEach, describe, expect, it, vi } from 'vitest';
import { evmTestWallet, type EvmTestWallet, type EvmTestWalletOptions } from '../../test/evm-wallet.ts';
import { NotSentError } from '../errors.ts';
import { EvmNetworkMismatchError, readVerifiedEvmChainId, switchOrAddEvmChain } from './network.ts';

const BASE = 8453;
const BASE_FACTS = {
  chainName: 'Base',
  nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  rpcUrls: ['https://base.example.test'],
};

describe('switching a wallet to a network', () => {
  let chainId: number;
  const addChain = vi.fn();
  const moveToBase = (): null => {
    chainId = BASE;
    return null;
  };

  function walletWith(answers: EvmTestWalletOptions['answers'] = {}): EvmTestWallet {
    return evmTestWallet({
      chainId: () => chainId,
      answers: { wallet_switchEthereumChain: moveToBase, wallet_addEthereumChain: addChain, ...answers },
    });
  }

  function walletThatRefusesWith(error: unknown): EvmTestWallet {
    return walletWith({
      wallet_switchEthereumChain: () => {
        throw error;
      },
    });
  }

  beforeEach(() => {
    chainId = 1;
    addChain.mockReset().mockImplementation(moveToBase);
  });

  it('asks nothing of a wallet that is there already', async () => {
    chainId = BASE;
    const wallet = walletWith();

    await switchOrAddEvmChain(wallet, BASE);

    expect(wallet.asked).not.toContain('wallet_switchEthereumChain');
  });

  it('asks the wallet to switch', async () => {
    const wallet = walletWith();

    await switchOrAddEvmChain(wallet, BASE);

    expect(await readVerifiedEvmChainId(wallet)).toBe(BASE);
    expect(addChain).not.toHaveBeenCalled();
  });

  it.each([
    ['at the top', { code: 4902 }],
    ['in the original error', { code: -32603, data: { originalError: { code: 4902 } } }],
    ['in the cause', { cause: { code: 4902 } }],
  ])('adds a network that the wallet does not know, with the code %s', async (_place, facts) => {
    const wallet = walletThatRefusesWith(Object.assign(new Error('Unrecognized chain'), facts));

    await switchOrAddEvmChain(wallet, BASE, { ...BASE_FACTS, blockExplorerUrls: ['https://basescan.org'] });

    expect(addChain).toHaveBeenCalledExactlyOnceWith([
      { chainId: '0x2105', ...BASE_FACTS, blockExplorerUrls: ['https://basescan.org'] },
    ]);
  });

  it('leaves out an empty list of explorers, which wallets refuse', async () => {
    const wallet = walletThatRefusesWith({ code: 4902 });

    await switchOrAddEvmChain(wallet, BASE, { ...BASE_FACTS, blockExplorerUrls: [] });

    expect(addChain).toHaveBeenCalledExactlyOnceWith([{ chainId: '0x2105', ...BASE_FACTS }]);
  });

  it.each([
    ['no facts about it', undefined],
    ['no node of it, which every wallet asks for', { ...BASE_FACTS, rpcUrls: [] }],
  ])('adds nothing when the page has %s', async (_case, facts) => {
    const wallet = walletThatRefusesWith(Object.assign(new Error('Unrecognized chain'), { code: 4902 }));

    await expect(switchOrAddEvmChain(wallet, BASE, facts)).rejects.toMatchObject({
      name: 'NotSentError',
      code: 4902,
      message: 'Unrecognized chain',
    });
    expect(addChain).not.toHaveBeenCalled();
  });

  it('adds nothing when the user says no', async () => {
    const wallet = walletThatRefusesWith(Object.assign(new Error('No thanks'), { code: 4001 }));

    await expect(switchOrAddEvmChain(wallet, BASE, BASE_FACTS)).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'declined',
      code: 4001,
      message: 'No thanks',
    });
    expect(addChain).not.toHaveBeenCalled();
  });

  it('waits for a wallet that answers before it has switched', async () => {
    const wallet = walletWith({
      wallet_switchEthereumChain: () => {
        setTimeout(moveToBase, 30);
        return null;
      },
    });

    await switchOrAddEvmChain(wallet, BASE);

    expect(await readVerifiedEvmChainId(wallet)).toBe(BASE);
  });

  it('fails when the wallet stays on its network', async () => {
    const wallet = walletWith({ wallet_switchEthereumChain: () => null });

    const switching = switchOrAddEvmChain(wallet, BASE, BASE_FACTS, { syncTimeoutMs: 20 });

    await expect(switching).rejects.toThrow(EvmNetworkMismatchError);
    await expect(switching).rejects.toThrow(NotSentError);
    await expect(switching).rejects.toMatchObject({
      name: 'EvmNetworkMismatchError',
      reason: 'wrong-network',
      expectedChainId: BASE,
      actualChainId: 1,
    });
  });
});

describe('reading the network of a wallet', () => {
  it.each([
    ['hexadecimal', '0x2105'],
    ['decimal', '8453'],
    ['a number', 8453],
  ])('understands an id that is %s', async (_form, eth_chainId) => {
    const wallet = evmTestWallet({ answers: { eth_chainId: () => eth_chainId, net_version: () => '8453' } });

    expect(await readVerifiedEvmChainId(wallet)).toBe(BASE);
  });

  it.each([['0x0'], ['0x'], [''], ['mainnet'], [null]])('knows no network from %s', async (eth_chainId) => {
    expect(
      await readVerifiedEvmChainId(evmTestWallet({ answers: { eth_chainId: () => eth_chainId } })),
    ).toBeNull();
  });

  it('knows no network when the wallet gives two different ones', async () => {
    expect(await readVerifiedEvmChainId(evmTestWallet({ answers: { net_version: () => '5' } }))).toBeNull();
  });

  it('does without the older method that some wallets have dropped', async () => {
    const wallet = evmTestWallet({
      answers: {
        net_version: () => {
          throw new Error('Method not found');
        },
      },
    });

    expect(await readVerifiedEvmChainId(wallet)).toBe(1);
  });
});
