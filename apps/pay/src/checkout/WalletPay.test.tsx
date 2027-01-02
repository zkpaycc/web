// @vitest-environment jsdom
import { Transaction } from '@mysten/sui/transactions';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { hexToBytes } from '@zkpay/core/bytes';
import type { MintedId } from '@zkpay/sdk/mint';
import { SYSTEM_PROGRAM_ID } from '@zkpay/chains/solana';
import { ZkpayInstruction } from '@zkpay/chains/solana/sweep';
import { decodeSolanaTransaction } from '@zkpay/wallets';
import { numberToBytes } from 'viem';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { schemeConstants } from '@zkpay/chains/evm';
import {
  SOL_PROGRAM_ID,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  suiNode,
} from '../../test/chain-fixtures.ts';
import { focusMovesTo } from '../../test/page.ts';
import { paymentAnswer, transferAnswer, zkpayKnowing } from '../../test/payment-answer.ts';
import { BSC, SOLANA, SOLANA_DEVNET, SUI, evmNetworkOf, mint } from '../../test/payments.ts';
import { openCheckout } from '../../test/render.tsx';
import { toBase64 } from '../../test/solana-logs.ts';
import { firstNodeRefuses, solanaNode } from '../../test/solana-rpc.ts';
import { SOLANA_DEVNET_PAYMENT } from '../../test/testnet-payments.ts';
import {
  EVM_ACCOUNT,
  evmWallet,
  installEvmWallet,
  installStandardWallet,
  solanaWallet,
  suiWallet,
  type EvmWalletStub,
} from '../../test/wallets.ts';

const API = 'https://api.example.test';
const BASE_CHAIN = 8453;
const ANOTHER_CHAIN = 1;
const HASH = `0x${'ab'.repeat(32)}`;

const payButton = () => screen.findByRole<HTMLButtonElement>('button', { name: 'Pay 25.00 USDC with MetaMask' });

const mainHeadings = () => screen.getAllByRole('heading', { level: 1 }).map(({ textContent }) => textContent);

const strangerTo = (wallet: EvmWalletStub): Pick<EvmWalletStub, 'request'> => ({
  request: (asked) => (asked.method === 'eth_accounts' ? Promise.resolve([]) : wallet.request(asked)),
});

async function pressPay(name: string | RegExp): Promise<void> {
  const button = await screen.findByRole<HTMLButtonElement>('button', { name });
  await waitFor(() => {
    expect(button.disabled).toBe(false);
  });
  fireEvent.click(button);
}

describe('paying from an EVM wallet', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint();
  });
  const open = (balance = 0n) => openCheckout(payment, evmNetworkOf(payment, balance));

  it('offers no wallet button in a browser without a wallet', async () => {
    open();

    await screen.findByText('Waiting for your payment');
    expect(screen.queryByRole('region', { name: 'Pay with your wallet' })).toBeNull();
  });

  it.each([
    ['warns of a wallet that holds too little', 24_999_999n, ['Your wallet holds only 24.999999 USDC.']],
    ['does not warn of a wallet that holds exactly enough', 25_000_000n, []],
  ])('%s', async (_, held, warnings) => {
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    const walletHolds: typeof fetch = (_url, init) => {
      const { method } = JSON.parse(init?.body as string) as { method: string };
      if (method === 'eth_getCode') return Promise.resolve(Response.json({ result: '0x' }));
      if (method === 'eth_getBalance') return Promise.resolve(Response.json({ result: '0x0' }));
      return Promise.resolve(Response.json({ result: `0x${held.toString(16).padStart(64, '0')}` }));
    };
    openCheckout(payment, evmNetworkOf(payment), { options: { fetchFn: walletHolds } });

    await screen.findByText('Your wallet holds no ETH for the network fee.');
    expect(screen.queryAllByText(/^Your wallet holds only/).map(({ textContent }) => textContent)).toEqual(warnings);
  });

  it('switches the network with one press and sends with the next', async () => {
    const send = vi.fn(() => HASH);
    const wallet = evmWallet(ANOTHER_CHAIN, send);
    installEvmWallet('MetaMask', wallet);
    open();

    await pressPay('Switch MetaMask to Base');

    expect(await screen.findByText('Switched MetaMask to Base. Press Pay again to confirm your transfer.')).toBeDefined();
    expect(wallet.asked).toContain('wallet_switchEthereumChain');
    expect(send).not.toHaveBeenCalled();

    await pressPay('Pay 25.00 USDC with MetaMask');

    expect(await screen.findByRole('heading', { level: 1, name: 'Sent from MetaMask' })).toBeDefined();
    expect(send).toHaveBeenCalledOnce();
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        from: EVM_ACCOUNT,
        data: expect.stringContaining(payment.deposit.address.slice(2).toLowerCase()) as unknown,
      }),
    );
  });

  it('shows the transfer, and how to pay only to somebody who has to pay again', async () => {
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    open();

    await pressPay('Pay 25.00 USDC with MetaMask');

    await focusMovesTo(() => screen.getByRole('heading', { name: 'Sent from MetaMask' }));
    const link = screen.getByRole('link', { name: /0xabab\.\.\.abab/ });
    expect(link.getAttribute('href')).toBe(`https://basescan.org/tx/${HASH}`);
    expect(link.closest('dd')?.previousElementSibling?.textContent).toBe('Your transaction');
    expect(screen.queryByRole('region', { name: 'Pay with your wallet' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Pay again' }));

    expect(await payButton()).toBeDefined();
  });

  it('keeps the pressed button in reach of the keyboard while the wallet asks', async () => {
    let answer: (hash: string) => void = () => undefined;
    const wallet = evmWallet(BASE_CHAIN, () => HASH);
    installEvmWallet('MetaMask', {
      request: (request) =>
        request.method === 'eth_sendTransaction'
          ? new Promise((resolve) => {
              answer = resolve;
            })
          : wallet.request(request),
    });
    installEvmWallet('Rabby', evmWallet(BASE_CHAIN, () => HASH));
    open();
    const button = await payButton();
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
    button.focus();

    fireEvent.click(button);

    expect(await screen.findByText(/^Confirm in MetaMask\. Check that \w{4} appears in the middle/)).toBeDefined();
    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-busy')).toBe('true');
    const others = within(screen.getByRole('group', { name: 'Or with another wallet' }));
    expect(others.getByRole<HTMLButtonElement>('button', { name: 'Pay 25.00 USDC with Rabby' }).disabled).toBe(true);

    answer(HASH);
    expect(await screen.findByRole('heading', { name: 'Sent from MetaMask' })).toBeDefined();
  });

  it('says that nothing was sent after the payer cancelled, and lets them try again', async () => {
    const send = vi.fn((): string => {
      throw Object.assign(new Error('User rejected the request.'), { code: 4001 });
    });
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, send));
    open();

    await pressPay('Pay 25.00 USDC with MetaMask');

    expect(await screen.findByText('You cancelled this in MetaMask. Nothing was sent.')).toBeDefined();
    expect((await payButton()).disabled).toBe(false);
  });

  it('offers to pay again after the network has rejected the transfer', async () => {
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    const answers: Readonly<Record<string, unknown>> = {
      eth_getTransactionReceipt: { status: '0x0', blockNumber: '0x1' },
      eth_blockNumber: '0x65',
    };
    const fetchFn: typeof fetch = (_url, init) => {
      const { method } = JSON.parse(init?.body as string) as { readonly method: string };
      return Promise.resolve(Response.json({ result: answers[method] }));
    };
    openCheckout(payment, evmNetworkOf(payment), { options: { fetchFn } });

    await pressPay('Pay 25.00 USDC with MetaMask');

    expect(await screen.findByRole('heading', { name: 'Payment failed on Base' })).toBeDefined();
    expect(screen.getByText(/^The network rejected this transaction, so nothing was paid\./)).toBeDefined();
    expect(await payButton()).toBeDefined();
  });

  it('waits for a payment that the wallet took as a batch without naming the transaction', async () => {
    const send = vi.fn(() => HASH);
    const wallet = evmWallet(BASE_CHAIN, send, {
      wallet_getCapabilities: () => ({ '0x2105': { atomic: { status: 'supported' } } }),
      wallet_sendCalls: () => ({ id: 'batch-1' }),
      wallet_getCallsStatus: () => {
        throw Object.assign(new Error('Method not found'), { code: -32_601 });
      },
    });
    installEvmWallet('MetaMask', wallet);
    open();

    await pressPay('Pay 25.00 USDC with MetaMask');

    expect(await screen.findByRole('heading', { name: 'Sent from MetaMask' })).toBeDefined();
    expect(screen.getByText('Waiting for the network to show it. This page updates by itself.')).toBeDefined();
    expect(screen.queryByText('Your transaction')).toBeNull();
    expect(screen.getByText('Only if your wallet says that the first transfer failed.')).toBeDefined();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([
    ['a payment of one amount', {}],
    ['a reusable address', { amount: null }],
  ])('shows only the newest transfer, and folds the way to pay again, after paying twice to %s', async (_what, terms) => {
    let sent = 0;
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => `0x${String((sent += 1)).repeat(64)}`));
    const minted = await mint(terms);
    openCheckout(minted, evmNetworkOf(minted));
    const pay = async (): Promise<void> => {
      const amount = screen.queryByLabelText('How much are you paying?');
      if (amount !== null) fireEvent.change(amount, { target: { value: '25' } });
      await pressPay('Pay 25.00 USDC with MetaMask');
    };
    await screen.findByRole('region', { name: 'Pay with your wallet' });
    await pay();
    fireEvent.click(await screen.findByRole('button', { name: 'Pay again' }));

    await pay();

    expect(await screen.findByRole('link', { name: /0x2222/ })).toBeDefined();
    expect(mainHeadings()).toEqual(['Sent from MetaMask']);
    expect(screen.queryByRole('region', { name: 'Pay with your wallet' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pay again' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('shows "Paid in full" in place of the transfer once zkpay has the money', async () => {
    let answer = paymentAnswer(payment);
    const send = (): string => {
      answer = paymentAnswer(payment, {
        sequence: 2,
        status: 'paid',
        received: { confirmed: '25000000', pending: '0' },
        transfers: [transferAnswer('25000000', { tx_hash: HASH })],
      });
      return HASH;
    };
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, send));
    const fetchFn: typeof fetch = (url, init) => zkpayKnowing(answer)(url, init);
    openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn } });

    await pressPay('Pay 25.00 USDC with MetaMask');

    await screen.findByRole('heading', { name: 'Sent from MetaMask' });
    await screen.findByRole('heading', { name: 'Paid in full' });
    expect(mainHeadings()).toEqual(['Paid in full']);
  });

  it('names the coin of the network that the wallet has run out of', async () => {
    const onBsc = await mint({ network: BSC, asset: 'USDT' });
    installEvmWallet('MetaMask', evmWallet(56, () => HASH));
    const fetchFn = vi.fn<typeof fetch>((_url, init) => {
      const { method } = JSON.parse(init?.body as string) as { readonly method: string };
      if (method === 'eth_getCode') return Promise.resolve(Response.json({ result: '0x' }));
      if (method === 'eth_getBalance') return Promise.resolve(Response.json({ result: '0x0' }));
      return Promise.resolve(Response.json({ result: `0x${'0'.repeat(56)}ffffffff` }));
    });
    openCheckout(onBsc, evmNetworkOf(onBsc), { options: { fetchFn } });

    await screen.findByText('Your wallet holds no BNB for the network fee.');
    const payment = screen.getByRole('region', { name: 'Pay with your wallet' });
    expect(within(payment).getByText('Your wallet holds no BNB for the network fee.')).toBeDefined();
  });

  it('says beforehand that a wallet asks to connect first', async () => {
    installEvmWallet('MetaMask', strangerTo(evmWallet(BASE_CHAIN, () => HASH)));
    open();
    await payButton();

    expect(screen.getByText('Your wallet asks you to connect first.')).toBeDefined();
  });

  it('puts the connected wallet first and shows the account it pays from', async () => {
    installEvmWallet('Rabby', strangerTo(evmWallet(BASE_CHAIN, () => HASH)));
    installEvmWallet('MetaMask', evmWallet(ANOTHER_CHAIN, () => HASH));
    open();

    const region = within(await screen.findByRole('region', { name: 'Pay with your wallet' }));
    await region.findByRole('button', { name: 'Switch MetaMask to Base' });
    expect(region.getAllByRole('button').map(({ textContent }) => textContent)).toEqual([
      'Switch MetaMask to Base',
      'Rabby',
    ]);
    expect(region.getByText('0x7099...79C8')).toBeDefined();
    expect(region.queryByText('Your wallet asks you to connect first.')).toBeNull();
    expect(region.getByText(/On another network/)).toBeDefined();
  });

  it('asks for the rest only, when a part has arrived', async () => {
    const send = vi.fn(() => HASH);
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, send));
    open(20_000_000n);

    await pressPay('Pay 5.00 USDC with MetaMask');

    await screen.findByRole('heading', { name: 'Sent from MetaMask' });
    const amount = 5_000_000n.toString(16).padStart(64, '0');
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ data: expect.stringMatching(`${amount}$`) as unknown }));
  });

  it('waits for the amount of a payment that takes any', async () => {
    const send = vi.fn(() => HASH);
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, send));
    const anyAmount = await mint({ asset: 'ETH', amount: null });
    openCheckout(anyAmount, evmNetworkOf(anyAmount));
    const button = await screen.findByRole<HTMLButtonElement>('button', { name: 'Pay ETH with MetaMask' });
    await screen.findByText('Checking');
    expect(button.disabled).toBe(true);
    expect(screen.getByText('Enter an amount first.')).toBeDefined();

    fireEvent.change(screen.getByLabelText('How much are you paying?'), { target: { value: '0.5' } });
    await pressPay('Pay 0.50 ETH with MetaMask');

    await screen.findByRole('heading', { name: 'Sent from MetaMask' });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: schemeConstants().factory,
        value: `0x${(5n * 10n ** 17n).toString(16)}`,
        data: expect.stringMatching(/^0x[0-9a-f]+$/i) as unknown,
      }),
    );
  });
});

describe('paying from the wallets of the other networks', () => {
  const signer = () =>
    vi.fn(({ transaction }: { readonly transaction: Uint8Array }) => Promise.resolve([{ signedTransaction: transaction }]));
  const signedInstructions = (sign: ReturnType<typeof signer>) =>
    decodeSolanaTransaction(sign.mock.calls[0]?.[0].transaction ?? new Uint8Array()).instructions;
  const asU64 = (amount: bigint) => numberToBytes(amount, { size: 8 }).reverse();

  function expectSolPaidAndForwarded(sign: ReturnType<typeof signer>, payment: MintedId, amount: bigint): void {
    const [transfer, sweep] = signedInstructions(sign).slice(-2);
    expect(transfer).toMatchObject({
      programId: SYSTEM_PROGRAM_ID,
      accounts: [{}, { address: payment.deposit.address }],
    });
    expect([...(transfer?.data ?? [])]).toEqual([2, 0, 0, 0, ...asU64(amount)]);
    expect(sweep?.programId).toBe(SOL_PROGRAM_ID);
    expect([...(sweep?.data ?? [])]).toEqual([ZkpayInstruction.SweepNative, ...hexToBytes(payment.digest)]);
  }

  it('sends SOL through the node of the payment, after the wallet has signed', async () => {
    const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    openCheckout(payment, createSolanaFixtureReader(), { options: { fetchFn: solanaNode('SolanaSignature777') } });

    await pressPay('Pay 0.01 SOL with Phantom');

    expect(await screen.findByRole('heading', { name: 'Sent from Phantom' })).toBeDefined();
    expect(sign).toHaveBeenCalledOnce();
    expectSolPaidAndForwarded(sign, payment, 10_000_000n);
    expect(screen.getByRole('link', { name: /^1+\.\.\.1+/ }).getAttribute('href')).toBe(
      `https://solscan.io/tx/${'1'.repeat(64)}`,
    );
  });

  it('does not block a partial SOL remainder below the empty-address minimum', async () => {
    const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    const reader = {
      ...createSolanaFixtureReader(),
      getBalance: (address: string) => Promise.resolve(address === payment.deposit.address ? 9_900_000n : 0n),
    };
    openCheckout(payment, reader, { options: { fetchFn: solanaNode('SolanaSignature777') } });

    await pressPay('Pay 0.0001 SOL with Phantom');

    expect(await screen.findByRole('heading', { name: 'Sent from Phantom' })).toBeDefined();
    expect(sign).toHaveBeenCalledOnce();
    expectSolPaidAndForwarded(sign, payment, 100_000n);
  });

  it.each([
    ['of the registry', 'USDC', 'Pay 25.00 USDC with Phantom'],
    [
      'that only the network knows',
      { address: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', standard: 'spl' },
      'Pay 25,000,000 smallest units with Phantom',
    ],
  ])('sends the exact amount of a token %s through the zkpay program', async (_token, asset, label) => {
    const amount = 25_000_000n;
    const payment = await mint({ network: SOLANA, asset, amount });
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    openCheckout(payment, createSolanaFixtureReader(), { options: { fetchFn: solanaNode('SolanaSignature777') } });

    await pressPay(label);

    expect(await screen.findByRole('heading', { name: 'Sent from Phantom' })).toBeDefined();
    const [payToken] = signedInstructions(sign).filter(({ programId }) => programId === SOL_PROGRAM_ID);
    expect([...(payToken?.data ?? [])]).toEqual([
      ZkpayInstruction.PayToken,
      ...hexToBytes(payment.digest),
      ...asU64(amount),
    ]);
  });

  it('pays through the next node of Solana when the first one turns the page away', async () => {
    const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    openCheckout(payment, createSolanaFixtureReader(), {
      options: firstNodeRefuses(solanaNode('SolanaSignature777')),
    });

    await pressPay('Pay 0.01 SOL with Phantom');

    expect(await screen.findByRole('heading', { name: 'Sent from Phantom' })).toBeDefined();
    expectSolPaidAndForwarded(sign, payment, 10_000_000n);
  });

  it.each([
    [
      'the wallet holds too little',
      { InsufficientFundsForRent: { account_index: 0 } },
      "Phantom doesn't hold enough for this amount and the network fee. Nothing was sent.",
    ],
    [
      'the amount is too small for an empty address',
      { InsufficientFundsForRent: { account_index: 1 } },
      "This amount is below the network's minimum for an empty address. Nothing was sent. Contact the seller.",
    ],
    [
      'the recipient can not receive the coin',
      { InstructionError: [2, { Custom: 0x7a6b_0010 }] },
      "The recipient's account for this coin is frozen, so the payment can't arrive. Nothing was sent. Don't send it to the address either, and ask the seller for another way to pay.",
    ],
  ])('says why it did not open the wallet when %s', async (_case, err, sentence) => {
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    const refused = { simulateTransaction: { value: { err, logs: [], unitsConsumed: 450 } } };
    openCheckout(await mint({ network: SOLANA }), createSolanaFixtureReader(), {
      options: { fetchFn: solanaNode('SolanaSignature777', refused) },
    });

    await pressPay('Pay 25.00 USDC with Phantom');

    expect((await screen.findByRole('alert')).textContent).toBe(sentence);
    expect(sign).not.toHaveBeenCalled();
  });

  it('tells which address the wallet will show when the payment has to go through it', async () => {
    const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
    const sign = vi.fn(() => new Promise<never>(() => undefined));
    installStandardWallet(solanaWallet('Phantom', sign));
    const waitsInTheDeposit = { simulateTransaction: { value: { err: null, logs: [], unitsConsumed: 450 } } };
    openCheckout(payment, createSolanaFixtureReader(), {
      options: { fetchFn: solanaNode('SolanaSignature777', waitsInTheDeposit) },
    });

    await pressPay('Pay 0.01 SOL with Phantom');

    expect(await screen.findByText(/^Confirm in Phantom\. Check that \w{4} appears in the middle/)).toBeDefined();
  });

  it('asks a Solana wallet to sign for the network of the payment', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    openCheckout(await mint({ network: SOLANA_DEVNET }), SOLANA_DEVNET_PAYMENT.reader, {
      options: { fetchFn: solanaNode('SolanaSignature777') },
    });

    await pressPay('Pay 25.00 USDC with Phantom');

    expect(await screen.findByRole('heading', { name: 'Sent from Phantom' })).toBeDefined();
    expect(sign).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ chain: 'solana:devnet' }));
  });

  it('leaves the sending to a Sui wallet', async () => {
    const payment = await mint({ network: SUI });
    const send = vi.fn(() => Promise.resolve({ digest: 'SuiPaymentDigest999' }));
    installStandardWallet(suiWallet('Slush', send));
    openCheckout(payment, createSuiFixtureReader());

    await pressPay('Pay 25.00 USDC with Slush');

    expect(await screen.findByRole('heading', { name: 'Sent from Slush' })).toBeDefined();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ chain: 'sui:mainnet' }));
    expect(screen.getByRole('link', { name: /SuiPay\.\.\.t999/ })).toBeDefined();
  });

  it('sends the next payment straight to the address, and says so, after Sui has cancelled one because the contract was busy', async () => {
    const payment = await mint({ network: SUI, asset: 'SUI', amount: 50_000_000n });
    const sent: Transaction[] = [];
    const notes: (string | null)[] = [];
    const send = async (input: unknown) => {
      notes.push(screen.getByText(/^Confirm .*Slush\./).textContent);
      sent.push(Transaction.from(await (input as { readonly transaction: Transaction }).transaction.toJSON()));
      return { digest: `SuiPaymentDigest${String(sent.length)}` };
    };
    const fetchFn = suiNode(() => ({ isContractBusy: sent.length === 1 }));
    installStandardWallet(suiWallet('Slush', send));
    openCheckout(payment, createSuiFixtureReader(), { options: { fetchFn } });

    await pressPay('Pay 0.05 SUI with Slush');
    expect(await screen.findByRole('heading', { name: 'Payment failed on Sui' })).toBeDefined();
    expect(screen.getByText(/this time with a plain transfer to the payment address\.$/)).toBeDefined();
    await pressPay('Pay 0.05 SUI with Slush');

    expect(await screen.findByRole('heading', { name: 'Sent from Slush' })).toBeDefined();
    const calls = sent.map((transaction) => transaction.getData().commands.map(({ $kind }) => $kind));
    expect(calls).toEqual([expect.arrayContaining(['MoveCall']), ['SplitCoins', 'TransferObjects']]);
    expect(JSON.stringify(sent[1]?.getData().inputs)).toContain(toBase64(payment.deposit.raw));
    expect(notes).toEqual([
      'Confirm the payment in Slush.',
      expect.stringMatching(/^Confirm in Slush\. Check that \w{4} appears in the middle/),
    ]);
  });
});
