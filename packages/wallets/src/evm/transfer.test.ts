import { decodeFunctionData, erc20Abi, type Address } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { evmTestWallet, type EvmTestWalletOptions } from '../../test/evm-wallet.ts';
import { EvmNetworkMismatchError } from './network.ts';
import { buildEvmPayerTransferTx, sendEvmPayerTransfer, sendEvmSweepTx } from './transfer.ts';

const PAYER: Address = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const DEPOSIT: Address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const USDC: Address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const HASH = `0x${'ab'.repeat(32)}`;
const PAYMENT = { chainId: 8453, from: PAYER, depositAddress: DEPOSIT, amountAtomic: 25_000_000n };

describe('the transaction of a payment', () => {
  it('sends the coin of the network with nothing else to do', () => {
    expect(buildEvmPayerTransferTx({ ...PAYMENT, tokenAddress: null })).toEqual({
      from: PAYER,
      to: DEPOSIT,
      value: '0x17d7840',
      data: '0x',
    });
  });

  it('calls transfer on a token, and nothing that lets anyone take more', () => {
    const { from, to, value, data } = buildEvmPayerTransferTx({ ...PAYMENT, tokenAddress: USDC });

    expect({ from, to, value }).toEqual({ from: PAYER, to: USDC, value: '0x0' });
    expect(decodeFunctionData({ abi: erc20Abi, data })).toEqual({
      functionName: 'transfer',
      args: [DEPOSIT, 25_000_000n],
    });
  });

  it.each([0n, -1n])('is not built for an amount of %s', (amountAtomic) => {
    expect(() => buildEvmPayerTransferTx({ ...PAYMENT, amountAtomic, tokenAddress: null })).toThrow(RangeError);
  });
});

describe('sending from an EVM wallet', () => {
  const sendTransaction = vi.fn<(params: readonly unknown[]) => unknown>(() => HASH);

  function walletWith(options: EvmTestWalletOptions = {}) {
    sendTransaction.mockClear();
    return evmTestWallet({
      accounts: [PAYER.toLowerCase()],
      chainId: () => PAYMENT.chainId,
      ...options,
      answers: { eth_sendTransaction: sendTransaction, ...options.answers },
    });
  }

  it('has the wallet send the payment', async () => {
    const payment = { ...PAYMENT, tokenAddress: USDC };

    expect(await sendEvmPayerTransfer(walletWith(), payment)).toBe(HASH);
    expect(sendTransaction).toHaveBeenCalledExactlyOnceWith([buildEvmPayerTransferTx(payment)]);
  });

  it('has the wallet call the contract that forwards the money', async () => {
    const call = { chainId: PAYMENT.chainId, from: PAYER, to: DEPOSIT, data: '0x1234' } as const;

    expect(await sendEvmSweepTx(walletWith(), call)).toBe(HASH);
    expect(sendTransaction).toHaveBeenCalledExactlyOnceWith([
      { from: PAYER, to: DEPOSIT, value: '0x0', data: '0x1234' },
    ]);
  });

  it('sends nothing on another network', async () => {
    const wallet = walletWith({ chainId: () => 1, answers: { wallet_switchEthereumChain: () => null } });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toThrow(
      EvmNetworkMismatchError,
    );
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it('opens the wallet when it is locked', async () => {
    const wallet = walletWith({ answers: { eth_accounts: () => [] } });

    expect(await sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).toBe(HASH);
    expect(wallet.asked).toContain('eth_requestAccounts');
  });
});
