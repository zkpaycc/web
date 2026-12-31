import { decodeId } from '@zkpay/core';
import { getSnapshot } from '@zkpay/registry';
import { anchorFromRegistry, mintId, type MintedId } from '@zkpay/sdk/mint';
import { bytesToHex, decodeFunctionData, erc20Abi, type Address } from 'viem';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { evmTestWallet, type EvmTestWalletOptions } from '../../test/evm-wallet.ts';
import { EvmNetworkMismatchError } from './network.ts';
import {
  buildEvmPayerTransferTx,
  sendEvmAtomicOrPlainPayment,
  sendEvmPayerTransfer,
  sendEvmSweepTx,
} from './transfer.ts';

const PAYER: Address = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
const DEPOSIT: Address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const USDC: Address = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const HASH = `0x${'ab'.repeat(32)}`;
const PAYMENT = { chainId: 8453, from: PAYER, depositAddress: DEPOSIT, amountAtomic: 25_000_000n };

function fail(): never {
  throw new Error('Internal error');
}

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
    expect(() => buildEvmPayerTransferTx({ ...PAYMENT, amountAtomic, tokenAddress: null })).toThrow(
      RangeError,
    );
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
    expect(sendTransaction).toHaveBeenCalledExactlyOnceWith([
      { chainId: '0x2105', ...buildEvmPayerTransferTx(payment) },
    ]);
  });

  it('has the wallet call the contract that forwards the money', async () => {
    const call = { chainId: PAYMENT.chainId, from: PAYER, to: DEPOSIT, data: '0x1234' } as const;

    expect(await sendEvmSweepTx(walletWith(), call)).toBe(HASH);
    expect(sendTransaction).toHaveBeenCalledExactlyOnceWith([
      { chainId: '0x2105', from: PAYER, to: DEPOSIT, value: '0x0', data: '0x1234' },
    ]);
  });

  it('sends nothing on another network', async () => {
    const wallet = walletWith({ chainId: () => 1, answers: { wallet_switchEthereumChain: () => null } });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toThrow(
      EvmNetworkMismatchError,
    );
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it('opens the wallet when it is locked, and finds the account among the others', async () => {
    const wallet = walletWith({
      answers: { eth_accounts: () => [], eth_requestAccounts: () => [DEPOSIT, PAYER.toLowerCase()] },
    });

    expect(await sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).toBe(HASH);
    expect(sendTransaction.mock.calls[0]?.[0]).toMatchObject([{ from: PAYER }]);
  });

  it('sends nothing from another account than the page has named', async () => {
    const wallet = walletWith({ accounts: [DEPOSIT] });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'no-account',
    });
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it('sends nothing when the wallet changes its network while it opens', async () => {
    let chainId = PAYMENT.chainId;
    const wallet = walletWith({
      chainId: () => chainId,
      answers: {
        eth_accounts: () => {
          chainId = 1;
          return [PAYER];
        },
      },
    });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toMatchObject({
      reason: 'wrong-network',
      actualChainId: 1,
    });
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  it('knows that nothing was sent when the user says no', async () => {
    const wallet = walletWith();
    sendTransaction.mockImplementationOnce(() => {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'declined',
      code: 4001,
    });
  });

  it('knows nothing when the wallet fails in any other way after it was asked to send', async () => {
    const trouble = Object.assign(new Error('Internal error'), { code: -32603 });
    const wallet = walletWith();
    sendTransaction.mockImplementationOnce(() => {
      throw trouble;
    });

    await expect(sendEvmPayerTransfer(wallet, { ...PAYMENT, tokenAddress: null })).rejects.toBe(trouble);
  });

  it.each([
    [
      'a wallet that fails before it is asked to send',
      { answers: { eth_accounts: () => null, eth_requestAccounts: fail } },
      1n,
    ],
    ['an amount of nothing', {}, 0n],
  ])('knows that nothing was sent with %s', async (_case, options, amountAtomic) => {
    const payment = { ...PAYMENT, amountAtomic, tokenAddress: null };

    await expect(sendEvmPayerTransfer(walletWith(options), payment)).rejects.toMatchObject({
      name: 'NotSentError',
      reason: 'other',
    });
    expect(sendTransaction).not.toHaveBeenCalled();
  });

  describe('to an address that already holds money', () => {
    const CHAIN_ID = 84_532;
    const CAN_BATCH = { wallet_getCapabilities: () => ({ '0x14a34': { atomic: { status: 'supported' } } }) };
    const onExecutionMode = vi.fn();
    let minted: MintedId;
    beforeAll(async () => {
      minted = await mintId({ network: 'base-sepolia', asset: 'ETH', amount: '100000' }, { destination: DEPOSIT });
    });

    const payFrom = (answers: EvmTestWalletOptions['answers']) => {
      onExecutionMode.mockClear();
      return sendEvmAtomicOrPlainPayment(walletWith({ chainId: () => CHAIN_ID, ...(answers && { answers }) }), {
        id: decodeId(minted.id),
        anchor: anchorFromRegistry(getSnapshot(), 'eip155', 1, 'eip155:84532'),
        chainId: CHAIN_ID,
        from: PAYER,
        amountAtomic: 100_000n,
        priorDepositBalance: 5n,
        onExecutionMode,
      });
    };

    it('sends a plain transfer when the wallet can not batch calls', async () => {
      const sent = await payFrom({ wallet_getCapabilities: () => ({}) });

      expect(sent).toEqual({ hash: HASH, executionMode: 'plain-transfer' });
      expect(onExecutionMode).toHaveBeenCalledWith('plain-transfer');
      expect(sendTransaction.mock.calls[0]?.[0]).toMatchObject([{ from: PAYER, to: minted.deposit.address }]);
    });

    it('sends the transfer and the forward in one batch', async () => {
      const sendCalls = vi.fn<(params: readonly unknown[]) => unknown>(() => ({ id: 'batch-1' }));
      const sent = await payFrom({
        ...CAN_BATCH,
        wallet_sendCalls: sendCalls,
        wallet_getCallsStatus: () => ({ status: 200, receipts: [{ transactionHash: HASH }] }),
      });

      expect(sent).toEqual({ hash: HASH, executionMode: 'direct-settle' });
      expect(onExecutionMode).toHaveBeenCalledWith('direct-settle');
      expect(sendCalls).toHaveBeenCalledOnce();
      const [{ calls }] = sendCalls.mock.calls[0]?.[0] as [{ readonly calls: readonly { readonly to: string }[] }];
      const factory = bytesToHex(decodeId(minted.id).fields.anchor);
      expect(calls.map(({ to }) => to.toLowerCase())).toEqual([minted.deposit.address.toLowerCase(), factory]);
      expect(sendTransaction).not.toHaveBeenCalled();
    });

    it('has no hash to show when the wallet took the batch but cannot tell its state', async () => {
      const sent = await payFrom({
        ...CAN_BATCH,
        wallet_sendCalls: () => ({ id: 'batch-1' }),
        wallet_getCallsStatus: () => {
          throw Object.assign(new Error('Method not found'), { code: -32_601 });
        },
      });

      expect(sent).toEqual({ hash: undefined, executionMode: 'direct-settle' });
      expect(sendTransaction).not.toHaveBeenCalled();
    });
  });
});
