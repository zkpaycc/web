import type { Transaction } from '@mysten/sui/transactions';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildSuiPayerTransferTx, sendSuiPayerTransfer, sendSuiSweepTx } from './transfer.ts';
import type { SuiWalletAdapter } from './types.ts';

const PAYER = `0x${'0d'.repeat(32)}`;
const DEPOSIT = `0x${'22'.repeat(32)}`;
const USDC = '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC';
const PAYMENT = { sender: PAYER, depositAddress: DEPOSIT, amountAtomic: 25_000_000n };

function kindsOf(transaction: unknown): readonly string[] {
  return (transaction as Transaction).getData().commands.map(({ $kind }) => $kind);
}

describe('the transaction of a payment on Sui', () => {
  it.each([
    ['when no coin type is given', undefined],
    ['by its short type', '0x2::sui::SUI'],
    ['by its full type', `0x${'0'.repeat(63)}2::sui::SUI`],
  ])('takes SUI out of the coin that also pays the fee, %s', async (_case, coinType) => {
    const transaction = await buildSuiPayerTransferTx({
      ...PAYMENT,
      ...(coinType === undefined ? {} : { coinType }),
    });

    expect(kindsOf(transaction)).toEqual(['SplitCoins', 'TransferObjects']);
    expect((transaction as Transaction).getData().sender).toBe(PAYER);
  });

  it('leaves it to the wallet to find the coins of a token', async () => {
    const transaction = await buildSuiPayerTransferTx({ ...PAYMENT, coinType: USDC });

    expect(kindsOf(transaction)).toEqual(['$Intent', 'TransferObjects']);
    expect((transaction as Transaction).getData().commands[0]).toMatchObject({
      $Intent: { name: 'CoinWithBalance', data: { type: USDC, balance: 25_000_000n } },
    });
  });

  it.each([0n, -1n])('is not built for an amount of %s', async (amountAtomic) => {
    await expect(buildSuiPayerTransferTx({ ...PAYMENT, amountAtomic })).rejects.toThrow(RangeError);
  });
});

describe('sending from a Sui wallet', () => {
  const signAndExecuteTransaction = vi.fn<SuiWalletAdapter['signAndExecuteTransaction']>();
  const wallet: SuiWalletAdapter = {
    name: 'Slush',
    accounts: [],
    connect: () => Promise.resolve([{ address: PAYER }]),
    signPersonalMessage: vi.fn(),
    signAndExecuteTransaction,
  };

  beforeEach(() => {
    signAndExecuteTransaction.mockReset().mockResolvedValue({ digest: 'SuiDigest' });
  });

  it('has the account that opens send the payment', async () => {
    expect(await sendSuiPayerTransfer({ wallet, chain: 'sui:mainnet', ...PAYMENT })).toBe('SuiDigest');

    const [request] = signAndExecuteTransaction.mock.calls[0] ?? [];
    expect(request).toMatchObject({ chain: 'sui:mainnet', address: PAYER });
    expect((request?.transaction as Transaction).getData().sender).toBe(PAYER);
  });

  it('hands the wallet a finished transaction as it is', async () => {
    const request = { chain: 'sui:testnet', address: PAYER, transaction: {} };

    expect(await sendSuiSweepTx({ wallet, ...request })).toBe('SuiDigest');
    expect(signAndExecuteTransaction).toHaveBeenCalledExactlyOnceWith(request);
  });

  it.each([
    ['the wallet opens no account', { connect: () => Promise.resolve([]) }, {}, 'no-account'],
    ['the wallet fails to open', { connect: () => Promise.reject(new Error('Locked')) }, {}, 'other'],
    ['the amount is nothing', {}, { amountAtomic: 0n }, 'other'],
  ])('knows that nothing was sent when %s', async (_case, walletChange, paymentChange, reason) => {
    const payment = {
      wallet: { ...wallet, ...walletChange },
      chain: 'sui:mainnet',
      ...PAYMENT,
      ...paymentChange,
    };

    await expect(sendSuiPayerTransfer(payment)).rejects.toMatchObject({ name: 'NotSentError', reason });
    expect(signAndExecuteTransaction).not.toHaveBeenCalled();
  });
});
