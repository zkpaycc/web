import { Transaction } from '@mysten/sui/transactions';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { keyOf } from '../../test/bytes.ts';
import { coinId, payerHolds, suiTestNodes } from '../../test/sui-node.ts';
import { buildSuiPayerTransferTx, sendSuiPayerTransfer, sendSuiSweepTx } from './transfer.ts';
import type { SuiWalletAdapter } from './types.ts';

const PAYER = `0x${'0d'.repeat(32)}`;
const DEPOSIT = `0x${'22'.repeat(32)}`;
const USDC = '0xdba34672e30cb065b1f93e3ab55318768fd6fef66c15942c9f7cb846e2f900e7::usdc::USDC';
const PAYMENT = { sender: PAYER, depositAddress: DEPOSIT, amountAtomic: 25_000_000n };
const WALLET: SuiWalletAdapter = {
  name: 'Slush',
  chains: ['sui:mainnet', 'sui:testnet'],
  isSingleFamily: true,
  capabilities: { canPay: true, canSignIn: true },
  accounts: [],
  connect: () => Promise.resolve([{ address: PAYER }]),
  signPersonalMessage: () => Promise.reject(new Error('Not asked for')),
  signAndExecuteTransaction: () => Promise.reject(new Error('Not asked for')),
};

function unreachable(): never {
  throw new TypeError('Failed to fetch');
}

function kindsOf(transaction: Transaction): readonly string[] {
  return transaction.getData().commands.map(({ $kind }) => $kind);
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
    expect(transaction.getData().sender).toBe(PAYER);
  });

  it.each([
    ['a token', USDC],
    ['a token that calls itself SUI', `0x${'66'.repeat(32)}::sui::SUI`],
  ])('leaves it open which coins hold %s', async (_case, coinType) => {
    const transaction = await buildSuiPayerTransferTx({ ...PAYMENT, coinType });

    expect(kindsOf(transaction)).toEqual(['$Intent', 'TransferObjects']);
    expect(transaction.getData().commands[0]).toMatchObject({
      $Intent: { name: 'CoinWithBalance', data: { type: coinType, balance: 25_000_000n } },
    });
  });

  it.each([0n, -1n])('is not built for an amount of %s', async (amountAtomic) => {
    await expect(buildSuiPayerTransferTx({ ...PAYMENT, amountAtomic })).rejects.toThrow(RangeError);
  });
});

describe('sending from a Sui wallet', () => {
  const signAndExecuteTransaction = vi.fn<SuiWalletAdapter['signAndExecuteTransaction']>();
  const wallet = { ...WALLET, signAndExecuteTransaction };

  beforeEach(() => {
    signAndExecuteTransaction.mockReset().mockResolvedValue({ digest: 'SuiDigest' });
  });

  it('has the account that opens send the payment', async () => {
    expect(await sendSuiPayerTransfer({ wallet, chain: 'sui:mainnet', ...PAYMENT })).toBe('SuiDigest');

    expect(signAndExecuteTransaction).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ chain: 'sui:mainnet', address: PAYER }),
    );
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

describe('a payment that a Sui wallet reads', () => {
  const NODE = 'https://node.example.test/graphql';
  const OTHER_NODE = 'https://other-node.example.test/graphql';
  const TOKEN_PAYMENT = { chain: 'sui:mainnet', rpcUrl: NODE, ...PAYMENT, coinType: USDC };
  const send = () => Promise.resolve({ digest: 'SuiDigest' });

  function readingWallet(then: () => Promise<{ readonly digest: string }> = send) {
    const texts: string[] = [];
    const signAndExecuteTransaction: SuiWalletAdapter['signAndExecuteTransaction'] = async (input) => {
      texts.push(await (input.transaction as Transaction).toJSON());
      return then();
    };
    return { wallet: { ...WALLET, signAndExecuteTransaction }, texts };
  }

  function inputsOf(text: string | undefined): readonly unknown[] {
    return (JSON.parse(text ?? '') as { readonly inputs: readonly unknown[] }).inputs;
  }

  it('is complete without a question to a node when it is in SUI', async () => {
    const { wallet, texts } = readingWallet();
    const { fetchFn, questions } = suiTestNodes(payerHolds([]));

    await sendSuiPayerTransfer({ wallet, chain: 'sui:mainnet', ...PAYMENT, rpcUrl: NODE, fetchFn });

    expect(texts.map((text) => kindsOf(Transaction.from(text)))).toEqual([['SplitCoins', 'TransferObjects']]);
    expect(questions).toEqual([]);
  });

  it.each([
    ['in one coin', [30_000_000n], ['SplitCoins', 'TransferObjects']],
    [
      'in more coins than a node shows at once',
      [10_000_000n, 1n, 10_000_000n, 1n, 10_000_000n],
      ['MergeCoins', 'SplitCoins', 'TransferObjects'],
    ],
  ])('names the coins of a token that the payer holds %s', async (_case, coins, kinds) => {
    const { wallet, texts } = readingWallet();
    const { fetchFn } = suiTestNodes(payerHolds(coins));

    expect(await sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fetchFn })).toBe('SuiDigest');

    expect(kindsOf(Transaction.from(texts[0] ?? ''))).toEqual(kinds);
    const named = coins.map((_, index) => ({
      Object: { ImmOrOwnedObject: { objectId: coinId(index), version: '7', digest: keyOf(index + 1) } },
    }));
    expect(inputsOf(texts[0])).toEqual(expect.arrayContaining(named));
  });

  it('takes no more coins than it needs', async () => {
    const { wallet, texts } = readingWallet();
    const { fetchFn } = suiTestNodes(payerHolds([20_000_000n, 20_000_000n, 20_000_000n]));

    await sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fetchFn });

    expect(texts[0]).toContain(coinId(1));
    expect(texts[0]).not.toContain(coinId(2));
  });

  it('takes the rest of a token from the balance of the address', async () => {
    const { wallet, texts } = readingWallet();
    const { fetchFn } = suiTestNodes(payerHolds([10_000_000n], 20_000_000n));

    await sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fetchFn });

    expect(inputsOf(texts[0])).toContainEqual({
      FundsWithdrawal: expect.objectContaining({
        reservation: expect.objectContaining({ MaxAmountU64: '15000000' }) as unknown,
      }) as unknown,
    });
  });

  it.each([
    ['the payer holds too little', payerHolds([1n]), 'other', 'Insufficient balance'],
    ['no node can answer', () => ({ data: null, errors: [{ message: 'Too busy' }] }), 'no-node', 'Too busy'],
    ['no node lets the page in', () => Response.json({}, { status: 403 }), 'no-node', 'HTTP 403'],
  ])('was not sent when %s, whatever the wallet says', async (_case, answer, reason, message) => {
    const { wallet } = readingWallet();
    const { fetchFn } = suiTestNodes(answer);
    const vagueWallet: SuiWalletAdapter = {
      ...wallet,
      signAndExecuteTransaction: (input) =>
        wallet
          .signAndExecuteTransaction(input)
          .catch(() => Promise.reject(new Error('Something went wrong'))),
    };

    await expect(
      sendSuiPayerTransfer({ wallet: vagueWallet, ...TOKEN_PAYMENT, fetchFn }),
    ).rejects.toMatchObject({
      name: 'NotSentError',
      reason,
      message: expect.stringContaining(message) as string,
    });
  });

  it('may have been sent when the wallet fails after it has read it', async () => {
    const trouble = new Error('Connection lost');
    const { wallet } = readingWallet(() => Promise.reject(trouble));
    const { fetchFn } = suiTestNodes(payerHolds([30_000_000n]));

    await expect(sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fetchFn })).rejects.toBe(trouble);
  });

  it('is the same every time the wallet reads it', async () => {
    const { wallet, texts } = readingWallet();
    const { fetchFn, questions } = suiTestNodes(payerHolds([30_000_000n]));
    const signAndExecuteTransaction: SuiWalletAdapter['signAndExecuteTransaction'] = async (input) => {
      await wallet.signAndExecuteTransaction(input);
      return wallet.signAndExecuteTransaction(input);
    };

    await sendSuiPayerTransfer({
      wallet: { ...wallet, signAndExecuteTransaction },
      ...TOKEN_PAYMENT,
      fetchFn,
    });

    expect(texts).toHaveLength(2);
    expect(texts[0]).toBe(texts[1]);
    expect(questions).toHaveLength(2);
  });

  it.each<[string, () => unknown]>([
    ['can not be reached', unreachable],
    ['has a problem', () => ({ data: null, errors: [{ message: 'Too busy' }] })],
    ['says nothing', () => ({})],
  ])('asks the next node when one %s', async (_case, trouble) => {
    const { wallet, texts } = readingWallet();
    const balances = payerHolds([30_000_000n]);
    const { fetchFn, questions } = suiTestNodes((question) =>
      question.url === NODE ? trouble() : balances(question),
    );

    await sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fallbackRpcUrls: [OTHER_NODE], fetchFn });

    expect(texts).toHaveLength(1);
    expect(new Set(questions.map(({ url }) => url))).toEqual(new Set([NODE, OTHER_NODE]));
  });

  describe('on a page that names no node', () => {
    const payOn = (chain: string, fetchFn: typeof fetch): Promise<string> =>
      sendSuiPayerTransfer({ wallet: readingWallet().wallet, chain, ...PAYMENT, coinType: USDC, fetchFn });

    it('asks a public one of the network', async () => {
      const { fetchFn, questions } = suiTestNodes(payerHolds([30_000_000n]));

      expect(await payOn('sui:testnet', fetchFn)).toBe('SuiDigest');
      expect(questions[0]?.url).toContain('testnet');
    });

    it('asks no public one that does not speak GraphQL', async () => {
      const { fetchFn, questions } = suiTestNodes(unreachable);

      await expect(payOn('sui:testnet', fetchFn)).rejects.toMatchObject({ name: 'NotSentError' });
      for (const { url } of questions) expect(url).toMatch(/\/graphql$/);
    });

    it('was not sent on a network without public nodes', async () => {
      const { fetchFn } = suiTestNodes(payerHolds([30_000_000n]));

      await expect(payOn('sui:devnet', fetchFn)).rejects.toMatchObject({
        name: 'NotSentError',
        reason: 'no-node',
        message: 'There is no public node for sui:devnet',
      });
    });
  });

  it('ignores party coins when selecting payer coins', async () => {
    const { wallet, texts } = readingWallet();
    const { fetchFn } = suiTestNodes(payerHolds([30_000_000n], 0n, [100_000_000n]));

    await sendSuiPayerTransfer({ wallet, ...TOKEN_PAYMENT, fetchFn });

    expect(texts).toHaveLength(1);
    const inputs = inputsOf(texts[0]);
    const serialized = JSON.stringify(inputs);
    expect(serialized).toContain(coinId(0));
    expect(serialized).not.toContain(coinId(1));
  });
});
