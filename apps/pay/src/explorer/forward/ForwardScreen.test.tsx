// @vitest-environment jsdom
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { schemeConstants } from '@zkpay/sdk/evm';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { dependencies } from '../../../package.json' with { type: 'json' };
import {
  SILENT_READER,
  SOL_DEST,
  SUI_DEST,
  brokenNetwork,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from '../../../test/chain-fixtures.ts';
import { addressesInView, focusMovesTo, hears, pageText, press } from '../../../test/page.ts';
import { MERCHANT, SOLANA, SOLANA_DEVNET, SUI, mint } from '../../../test/payments.ts';
import { openPage } from '../../../test/render.tsx';
import { solanaNode } from '../../../test/solana-rpc.ts';
import { SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT } from '../../../test/testnet-payments.ts';
import {
  EVM_ACCOUNT,
  evmWallet,
  installEvmWallet,
  installStandardWallet,
  solanaWallet,
  suiWallet,
} from '../../../test/wallets.ts';

const BASE_CHAIN = 8453;
const HASH = `0x${'ab'.repeat(32)}`;
const LOCAL_PARTS = ['header', 'summary-sheet', 'asset-actions', 'recovery-panel'];

const holding = ({ deposit }: MintedId, balance: bigint) =>
  createEip155FixtureReader({ deposit: deposit.address, balance });
const bill = () => screen.getByTestId('explorer-forward-summary-sheet').textContent;
const command = async () => (await screen.findByRole('code')).textContent;

function openForward(id: string, reader: unknown, fetchFn?: typeof fetch): void {
  openPage(`/x/${id}#area=forward`, { options: { openReader: () => reader, ...(fetchFn === undefined ? {} : { fetchFn }) } });
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('forwarding a payment on Base', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint({ amount: 100_000_000n });
  });

  it('says who the page is for, where the money goes and what zkpay takes, without asking zkpay', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    openForward(payment.id, holding(payment, 100_000_000n), fetchFn);

    await screen.findByRole('button', { name: 'Forward with MetaMask' });
    expect(screen.getByText(/^For merchants and operators: .+ it's a scam\.$/)).toBeDefined();
    expect(addressesInView()).toEqual([MERCHANT]);
    expect(screen.queryByRole('button', { name: /^Copy Base/ })).toBeNull();
    expect(bill()).toMatch(/At the payment address.*100\.00 USDC.*zkpay fee \(0\.5%\).*0\.50 USDC.*To the recipient.*99\.50 USDC/);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    for (const name of LOCAL_PARTS) {
      expect(screen.getByTestId(`explorer-forward-${name}`).dataset['source']).toBe('local');
    }
  });

  it('sends the transaction of the zkpay contract from the wallet, and then says so', async () => {
    const send = vi.fn(() => HASH);
    installEvmWallet('MetaMask', evmWallet(1, send));
    openForward(payment.id, holding(payment, 100_000_000n));

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with MetaMask' }));

    await focusMovesTo(() => screen.getByRole('heading', { level: 1, name: 'Forward sent' }));
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ from: EVM_ACCOUNT, to: schemeConstants().factory, value: '0x0' }),
    );
    const link = screen.getByRole('link', { name: /0xabab\.\.\.abab/ });
    expect(link.getAttribute('href')).toBe(`https://basescan.org/tx/${HASH}`);
    expect(link.closest('dd')?.previousElementSibling?.textContent).toBe('Your transaction');
    expect(document.title).toBe('Forward sent - zkpay');
    expect(screen.getByRole('link', { name: 'Back to the record' }).getAttribute('href')).toBe(`/x/${payment.id}`);
  });

  it('says aloud that the wallet waits, and what went wrong there', async () => {
    const refusal = Promise.withResolvers<never>();
    const wallet = evmWallet(BASE_CHAIN, () => HASH);
    installEvmWallet('MetaMask', {
      request: (request) =>
        request.method === 'eth_sendTransaction' ? refusal.promise : wallet.request(request),
    });
    openForward(payment.id, holding(payment, 100_000_000n));

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with MetaMask' }));
    await hears('Confirm in MetaMask.');
    refusal.reject(new Error('execution reverted'));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('execution reverted');
    expect(alert.textContent).toContain("This wasn't sent. Try again, or use the command below.");
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Forward with MetaMask' }).disabled).toBe(false);
  });

  it.each([
    [0n, 'There is nothing to forward at this address right now.'],
    [1n, 'Too small to forward. It will go with the next payment.'],
  ])('offers no wallet for %s base units', async (balance, reason) => {
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    openForward(payment.id, holding(payment, balance));

    expect(await screen.findByText(reason)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Forward with/ })).toBeNull();
  });

  it('has a command for somebody without a browser wallet', async () => {
    openForward(payment.id, holding(payment, 100_000_000n));

    expect(await screen.findByText(/^No wallet found in this browser\. Use the command below/)).toBeDefined();
    expect(await command()).toMatch(
      new RegExp(`^npx zkpay-recover@${dependencies['@zkpay/sdk']} sweep ${payment.id} --rpc https://\\S+ --key env:SWEEPER_KEY$`),
    );
  });

  it('does not guess an amount while the network is silent, and goes on once it answers', async () => {
    const { reader, repair } = brokenNetwork(holding(payment, 100_000_000n));
    openForward(payment.id, reader);

    expect(await screen.findByText("Can't reach the Base network right now.")).toBeDefined();
    expect(pageText()).not.toContain('0.00 USDC');
    expect(await command()).toContain(payment.id);
    repair();

    press('Try again');

    await focusMovesTo(() => screen.getByRole('group', { name: 'Goes to' }));
    expect(bill()).toContain('99.50 USDC');
  });
});

describe('forwarding a payment on Solana', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint({ network: SOLANA });
  });
  const reader = { ...createSolanaFixtureReader(), getTokenAccountBalance: () => Promise.resolve(25_000_000n) };
  const signer = () =>
    vi.fn(({ transaction }: { readonly transaction: Uint8Array }) => Promise.resolve([{ signedTransaction: transaction }]));

  it('lets the wallet sign, and sends the transaction through the network source', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    openForward(payment.id, reader, solanaNode('SolanaForward777'));

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with Phantom' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(sign).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: /Solana\.\.\.d777/ })).toBeDefined();
    expect(addressesInView()).not.toContain(SOL_DEST);
  });

  it('is signed for the network of the payment', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    const { id } = await mint({ network: SOLANA_DEVNET });
    const onDevnet = { ...SOLANA_DEVNET_PAYMENT.reader, getTokenAccountBalance: () => Promise.resolve(25_000_000n) };
    openForward(id, onDevnet, solanaNode('SolanaForward777'));

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with Phantom' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(sign).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ chain: 'solana:devnet' }));
  });

  it('is refused by a wallet that only knows the old kind of transaction, and left to the command', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Oldtimer', sign, ['legacy']));
    openForward(payment.id, reader, solanaNode('SolanaForward777'));

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with Oldtimer' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Oldtimer does not advertise v0 transaction support.');
    expect(sign).not.toHaveBeenCalled();
    expect(await command()).toContain('zkpay-recover');
  });

  it('opens the token account of an address that has none, and keeps the way to forward', async () => {
    installStandardWallet(solanaWallet('Phantom', signer()));
    openForward(payment.id, reader, solanaNode('SolanaAccount888'));
    expect(await screen.findByRole('heading', { name: 'Open the USDC account of this address' })).toBeDefined();

    press('Create it with Phantom');

    const note = await screen.findByText(/^Token account created\./);
    expect(document.activeElement?.contains(note)).toBe(true);
    expect(screen.getByRole('link', { name: /Solana\.\.\.t888/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Create it with Phantom' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Forward with Phantom' })).toBeDefined();
  });
});

describe('forwarding a payment on Sui', () => {
  it('sends on both forms in which the address holds money', async () => {
    const payment = await mint({ network: SUI });
    const send = vi.fn(() => Promise.resolve({ digest: 'SuiForwardDigest42' }));
    installStandardWallet(suiWallet('Slush', send));
    openForward(payment.id, {
      ...createSuiFixtureReader(),
      getBalance: () =>
        Promise.resolve({ totalBalance: 25_000_000n, coinObjectsBalance: 15_000_000n, addressBalance: 10_000_000n }),
      listCoins: () =>
        Promise.resolve([{ coinObjectId: SUI_DEST, version: '7', digest: '1'.repeat(32), balance: 15_000_000n }]),
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Forward with Slush' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ chain: 'sui:mainnet' }));
    expect(screen.getByRole('link', { name: /SuiFor\.\.\.st42/ })).toBeDefined();
  });

  it('shows the split of each form', async () => {
    const payment = await mint({ network: SUI });
    openForward(payment.id, {
      ...createSuiFixtureReader(),
      getBalance: () =>
        Promise.resolve({ totalBalance: 25_000_000n, coinObjectsBalance: 15_000_000n, addressBalance: 10_000_000n }),
    });

    await screen.findByRole('heading', { name: 'Coin objects' });
    expect(bill()).toMatch(/Coin objects.*14\.925 USDC.*Address balance.*9\.95 USDC/);
  });

  it('gives the command a node that it can use, which is another one than the page asks', async () => {
    openForward(SUI_TESTNET_PAYMENT.id, SUI_TESTNET_PAYMENT.reader);

    expect(await command()).toContain('--rpc https://fullnode.testnet.sui.io:443 --key env:SWEEPER_KEY');
  });

  it('needs an answer of the network, because nothing else can vouch for the contract', async () => {
    const payment = await mint({ network: SUI });
    openForward(payment.id, SILENT_READER);

    expect(await screen.findByText("Can't reach the Sui network right now.")).toBeDefined();
    expect(screen.queryByRole('code')).toBeNull();
  });
});
