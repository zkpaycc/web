import type { Address } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { evmTestWallet } from '../../test/evm-wallet.ts';
import { EvmNetworkMismatchError } from './network.ts';
import {
  isMissingChainAccountPermission,
  withChainAccountPermissionRetry,
} from './permissions.ts';

const PAYER: Address = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const OTHER: Address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const SEPOLIA = 11_155_111;

function missingAddressError() {
  return Object.assign(new Error('Invalid parameters: must provide an Ethereum address.'), {
    code: -32602,
  });
}

describe('isMissingChainAccountPermission', () => {
  it('matches MetaMask Mobile -32602 missing-address errors (top-level and wrapped) and 4100', () => {
    expect(isMissingChainAccountPermission(missingAddressError())).toBe(true);
    expect(isMissingChainAccountPermission({ cause: missingAddressError() })).toBe(true);
    expect(
      isMissingChainAccountPermission({ data: { originalError: missingAddressError() } }),
    ).toBe(true);
    expect(isMissingChainAccountPermission({ code: 4100, message: 'Unauthorized' })).toBe(true);
  });

  it('ignores unrelated RPC and user errors', () => {
    expect(isMissingChainAccountPermission({ code: -32602, message: 'Invalid gas limit' })).toBe(
      false,
    );
    expect(isMissingChainAccountPermission({ code: -32000, message: 'execution reverted' })).toBe(
      false,
    );
    expect(isMissingChainAccountPermission({ code: 4001, message: 'User rejected' })).toBe(false);
    expect(isMissingChainAccountPermission(new Error('network error'))).toBe(false);
    expect(isMissingChainAccountPermission(null)).toBe(false);
  });
});

describe('withChainAccountPermissionRetry', () => {
  it('revokes, re-requests accounts, checks chain, and retries once on -32602', async () => {
    const wallet = evmTestWallet({
      accounts: [PAYER.toLowerCase()],
      chainId: () => SEPOLIA,
      answers: {
        wallet_revokePermissions: () => null,
      },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError())
      .mockResolvedValueOnce('0xok');

    const result = await withChainAccountPermissionRetry(
      wallet,
      { chainId: SEPOLIA, from: PAYER },
      run,
    );

    expect(result).toBe('0xok');
    expect(run).toHaveBeenCalledTimes(2);
    expect(run).toHaveBeenNthCalledWith(1, PAYER);
    expect(run).toHaveBeenNthCalledWith(2, PAYER);
    expect(wallet.asked).toEqual([
      'wallet_revokePermissions',
      'eth_requestAccounts',
      'eth_chainId',
      'net_version',
      'eth_chainId',
      'net_version',
    ]);
  });

  it('also retries once on EIP-1193 4100 Unauthorized', async () => {
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => SEPOLIA,
      answers: { wallet_revokePermissions: () => null },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce({ code: 4100, message: 'Unauthorized' })
      .mockResolvedValueOnce('0xok');

    expect(
      await withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).toBe('0xok');
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('falls back to wallet_requestPermissions when wallet_revokePermissions is unsupported', async () => {
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => SEPOLIA,
      answers: {
        wallet_revokePermissions: () => {
          throw Object.assign(new Error('Method not found'), { code: -32601 });
        },
        wallet_requestPermissions: () => [{ parentCapability: 'eth_accounts' }],
      },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError())
      .mockResolvedValueOnce('0xok');

    expect(
      await withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).toBe('0xok');
    expect(wallet.asked).toContain('wallet_requestPermissions');
  });

  it('restores the target chain after reconnect shifts chainId', async () => {
    let activeChain = SEPOLIA;
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => activeChain,
      answers: {
        wallet_revokePermissions: () => {
          activeChain = 1;
          return null;
        },
        wallet_switchEthereumChain: ([params]) => {
          activeChain = Number((params as { chainId: string }).chainId);
          return null;
        },
      },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError())
      .mockResolvedValueOnce('0xrestored');

    expect(
      await withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).toBe('0xrestored');
    expect(wallet.asked).toContain('wallet_switchEthereumChain');
    expect(activeChain).toBe(SEPOLIA);
  });

  it('aborts without retrying if the target chain cannot be restored', async () => {
    let activeChain = SEPOLIA;
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => activeChain,
      answers: {
        wallet_revokePermissions: () => {
          activeChain = 1;
          return null;
        },
        wallet_switchEthereumChain: () => null,
      },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError());

    await expect(
      withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).rejects.toBeInstanceOf(EvmNetworkMismatchError);
    expect(run).toHaveBeenCalledOnce();
  });

  it('throws NotSentError(declined) with no retry when the user rejects revoke', async () => {
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => SEPOLIA,
      answers: {
        wallet_revokePermissions: () => {
          throw Object.assign(new Error('User rejected request.'), { code: 4001 });
        },
      },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError());

    await expect(
      withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).rejects.toMatchObject({ name: 'NotSentError', reason: 'declined', code: 4001 });
    expect(run).toHaveBeenCalledOnce();
  });

  it('does not loop if the retry still fails with missing chain account permission', async () => {
    const wallet = evmTestWallet({
      accounts: [PAYER],
      chainId: () => SEPOLIA,
      answers: { wallet_revokePermissions: () => null },
    });
    const run = vi.fn<(account: Address) => Promise<string>>().mockRejectedValue(missingAddressError());

    await expect(
      withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).rejects.toMatchObject({ name: 'NotSentError', reason: 'no-account' });
    expect(run).toHaveBeenCalledTimes(2);
  });

  it('uses the newly permitted account unless keepSameAccount is true', async () => {
    const wallet = evmTestWallet({
      accounts: [OTHER],
      chainId: () => SEPOLIA,
      answers: { wallet_revokePermissions: () => null },
    });
    const run = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError())
      .mockResolvedValueOnce('0xok');

    expect(
      await withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).toBe('0xok');
    expect(run).toHaveBeenNthCalledWith(2, OTHER);

    const strictRun = vi
      .fn<(account: Address) => Promise<string>>()
      .mockRejectedValueOnce(missingAddressError());
    await expect(
      withChainAccountPermissionRetry(
        wallet,
        { chainId: SEPOLIA, from: PAYER, keepSameAccount: true },
        strictRun,
      ),
    ).rejects.toMatchObject({ name: 'NotSentError', reason: 'no-account' });
    expect(strictRun).toHaveBeenCalledOnce();
  });

  it('never retries unrelated errors', async () => {
    const wallet = evmTestWallet({ accounts: [PAYER], chainId: () => SEPOLIA });
    const boom = Object.assign(new Error('execution reverted'), { code: -32000 });
    const run = vi.fn<(account: Address) => Promise<string>>().mockRejectedValueOnce(boom);

    await expect(
      withChainAccountPermissionRetry(wallet, { chainId: SEPOLIA, from: PAYER }, run),
    ).rejects.toBe(boom);
    expect(run).toHaveBeenCalledOnce();
    expect(wallet.asked).toEqual([]);
  });
});
