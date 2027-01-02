// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { schemeConstants } from '@zkpay/chains/evm';
import type { SuiReader } from '@zkpay/chains/sui';
import type { MintedId } from '@zkpay/sdk/mint';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  SOL_DEST,
  SUI_DEST,
  brokenNetwork,
  createSolanaFixtureReader,
  createSuiFixtureReader,
} from '../../../test/chain-fixtures.ts';
import { addressesInView, focusMovesTo, hears, pageText, press, pressOnceThere } from '../../../test/page.ts';
import { BASE, MERCHANT, SOLANA, SOLANA_DEVNET, SUI, evmNetworkOf, mint } from '../../../test/payments.ts';
import { openPage } from '../../../test/render.tsx';
import { firstNodeRefuses, solanaNode } from '../../../test/solana-rpc.ts';
import { SOLANA_DEVNET_PAYMENT, SUI_TESTNET_PAYMENT } from '../../../test/testnet-payments.ts';
import {
  EVM_ACCOUNT,
  evmWallet,
  installEvmWallet,
  installStandardWallet,
  solanaWallet,
  suiWallet,
} from '../../../test/wallets.ts';
import type { PipelineOptions } from '../../pipeline.ts';
import { saveCustomRpcUrl } from '../../rpc.ts';

const BASE_CHAIN = 8453;
const HASH = `0x${'ab'.repeat(32)}`;
const LOCAL_PARTS = ['header', 'summary-sheet', 'asset-actions', 'recovery-panel'];

const bill = () => screen.getByTestId('explorer-forward-summary-sheet').textContent;
const command = async () => (await screen.findByRole('code')).textContent;

function openForward(id: string, reader: unknown, options: PipelineOptions = {}): void {
  openPage(`/x/${id}#area=forward`, { options: { openReader: () => reader, ...options } });
}

describe('forwarding a payment on Base', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint({ amount: 100_000_000n });
  });

  it('says who the page is for and where the money goes, without asking zkpay', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    openForward(payment.id, evmNetworkOf(payment, 100_000_000n), { fetchFn });

    await screen.findByRole('button', { name: 'Forward with MetaMask' });
    expect(screen.getByText(/^For merchants and operators: .+ it's a scam\.$/)).toBeDefined();
    expect(addressesInView()).toEqual([MERCHANT]);
    expect(screen.queryByRole('button', { name: /^Copy Base/ })).toBeNull();
    expect(bill()).toMatch(/At the payment address.*100\.00 USDC/);
    expect(bill()).not.toMatch(/0\.5%|zkpay fee/);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
    for (const name of LOCAL_PARTS) {
      expect(screen.getByTestId(`explorer-forward-${name}`).dataset['source']).toBe('local');
    }
  });

  it('sends the transaction of the zkpay contract from the wallet, and then says so', async () => {
    const send = vi.fn(() => HASH);
    installEvmWallet('MetaMask', evmWallet(1, send));
    openForward(payment.id, evmNetworkOf(payment, 100_000_000n));

    await pressOnceThere('Forward with MetaMask');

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
    openForward(payment.id, evmNetworkOf(payment, 100_000_000n));

    await pressOnceThere('Forward with MetaMask');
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
  ])('offers no wallet for %s smallest units', async (balance, reason) => {
    installEvmWallet('MetaMask', evmWallet(BASE_CHAIN, () => HASH));
    openForward(payment.id, evmNetworkOf(payment, balance));

    expect(await screen.findByText(reason)).toBeDefined();
    expect(screen.queryByRole('button', { name: /^Forward with/ })).toBeNull();
  });

  it('has a command for somebody without a browser wallet', async () => {
    openForward(payment.id, evmNetworkOf(payment, 100_000_000n));

    expect(await screen.findByText(/^No wallet found in this browser\. Use the command below/)).toBeDefined();
    expect(await command()).toMatch(
      new RegExp(`^${RECOVER_CLI} sweep ${payment.id} --rpc 'https://\\S+' --key env:SWEEPER_KEY$`),
    );
  });

  it('quotes a source URL in the command, where a bare & would cut it off', async () => {
    saveCustomRpcUrl(BASE, 'https://rpc.example.test/v1?key=abc&mode=fast');
    try {
      openForward(payment.id, evmNetworkOf(payment, 100_000_000n));
      expect(await command()).toContain("--rpc 'https://rpc.example.test/v1?key=abc&mode=fast' --key env:SWEEPER_KEY");
    } finally {
      localStorage.clear();
    }
  });

  it('does not guess an amount while the network is silent, and goes on once it answers', async () => {
    const { reader, repair } = brokenNetwork(evmNetworkOf(payment, 100_000_000n));
    openForward(payment.id, reader);

    expect(await screen.findByText("Can't reach the Base network right now.")).toBeDefined();
    expect(pageText()).not.toContain('0.00 USDC');
    expect(await command()).toContain(payment.id);
    repair();

    press('Try again');

    await focusMovesTo(() => screen.getByRole('group', { name: 'Goes to' }));
    expect(bill()).toContain('100.00 USDC');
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
    openForward(payment.id, reader, { fetchFn: solanaNode('SolanaForward777') });

    await pressOnceThere('Forward with Phantom');

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(sign).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: /^1+\.\.\.1+/ })).toBeDefined();
    expect(addressesInView()).not.toContain(SOL_DEST);
  });

  it('goes through the next node of Solana when the first one turns the page away', async () => {
    installStandardWallet(solanaWallet('Phantom', signer()));
    openForward(payment.id, reader, firstNodeRefuses(solanaNode('SolanaForward777')));

    await pressOnceThere('Forward with Phantom');

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
  });

  it('is signed for the network of the payment', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Phantom', sign));
    const { id } = await mint({ network: SOLANA_DEVNET });
    const onDevnet = { ...SOLANA_DEVNET_PAYMENT.reader, getTokenAccountBalance: () => Promise.resolve(25_000_000n) };
    openForward(id, onDevnet, { fetchFn: solanaNode('SolanaForward777') });

    await pressOnceThere('Forward with Phantom');

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(sign).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ chain: 'solana:devnet' }));
  });

  it('is refused by a wallet that only knows the old kind of transaction, and left to the command', async () => {
    const sign = signer();
    installStandardWallet(solanaWallet('Oldtimer', sign, ['legacy']));
    openForward(payment.id, reader, { fetchFn: solanaNode('SolanaForward777') });

    await pressOnceThere('Forward with Oldtimer');

    expect((await screen.findByRole('alert')).textContent).toContain('Oldtimer does not advertise v0 transaction support.');
    expect(sign).not.toHaveBeenCalled();
    expect(await command()).toContain('zkpay-recover');
  });

  it('opens the token account of an address that has none, and keeps the way to forward', async () => {
    installStandardWallet(solanaWallet('Phantom', signer()));
    openForward(payment.id, reader, { fetchFn: solanaNode('SolanaAccount888') });
    expect(await screen.findByRole('heading', { name: 'Open the USDC account of this address' })).toBeDefined();

    press('Create it with Phantom');

    await screen.findByText(/^Token account created\./);
    expect(document.activeElement?.textContent).toMatch(/^Token account created\./);
    expect(screen.getByRole('link', { name: /^1+\.\.\.1+/ })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Create it with Phantom' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Forward with Phantom' })).toBeDefined();
  });
});

describe('forwarding a payment on Sui', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint({ network: SUI });
  });
  const reader: SuiReader = {
    ...createSuiFixtureReader(),
    getBalance: () =>
      Promise.resolve({ totalBalance: 25_000_000n, coinObjectsBalance: 15_000_000n, addressBalance: 10_000_000n }),
    listCoins: () =>
      Promise.resolve([{ coinObjectId: SUI_DEST, version: '7', digest: '1'.repeat(32), balance: 15_000_000n }]),
  };

  it('sends on both forms in which the address holds money', async () => {
    const send = vi.fn(() => Promise.resolve({ digest: 'SuiForwardDigest42' }));
    installStandardWallet(suiWallet('Slush', send));
    openForward(payment.id, reader);

    await pressOnceThere('Forward with Slush');

    expect(await screen.findByRole('heading', { level: 1, name: 'Forward sent' })).toBeDefined();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ chain: 'sui:mainnet' }));
    expect(screen.getByRole('link', { name: /SuiFor\.\.\.st42/ })).toBeDefined();
  });

  it('shows the balance of each form', async () => {
    openForward(payment.id, reader);

    await screen.findByRole('heading', { name: 'Coin objects' });
    expect(bill()).toMatch(/Coin objects.*15\.00 USDC.*Address balance.*10\.00 USDC/);
  });

  it('gives the command a node that it can use, which is another one than the page asks', async () => {
    openForward(SUI_TESTNET_PAYMENT.id, SUI_TESTNET_PAYMENT.reader);

    expect(await command()).toContain("--rpc 'https://fullnode.testnet.sui.io:443' --key env:SWEEPER_KEY");
  });

  it('needs an answer of the network, because nothing else can vouch for the contract', async () => {
    openForward(payment.id, SILENT_READER);

    expect(await screen.findByText("Can't reach the Sui network right now.")).toBeDefined();
    expect(pageText()).not.toContain(`${RECOVER_CLI} sweep`);
  });
});
