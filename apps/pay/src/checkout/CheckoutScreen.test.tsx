// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { Eip155Reader } from '@zkpay/chains/evm';
import { encodeSolanaAssetTerm } from '@zkpay/chains/solana';
import { CORE_TERM_TAGS } from '@zkpay/core';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { drawQr } from '@zkpay/ui/lib/draw-qr';
import { RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  SOL_DEST,
  brokenNetwork,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  slowNetwork,
} from '../../test/chain-fixtures.ts';
import {
  addressesInView,
  catchJsonDownload,
  focusMovesTo,
  hears,
  pageText,
  payControls,
  press,
  pressOnceThere,
} from '../../test/page.ts';
import { paymentAnswer, settlementAnswer, transferAnswer, zkpayKnowing } from '../../test/payment-answer.ts';
import {
  BASE,
  MERCHANT,
  NEAR_PAYMENT_ID,
  SOLANA,
  SUI,
  evmNetworkOf,
  mint,
  withTerm,
} from '../../test/payments.ts';
import { openCheckout, openPage } from '../../test/render.tsx';
import { asksSanctionsList } from '../../test/sanctions-list.ts';
import { OTHER_CONTRACTS } from '../../test/testnet-payments.ts';

const API = 'https://api.example.test';
const USDC_ON_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const SOMEBODY_ELSE = '0x000000000000000000000000000000000000dEaD';

const ACCOUNT_COST = /^Your wallet also pays about 0\.00076 SOL to open this address's USDC account/;

const REUSABLE_NOTE = "Always copy this address from the seller's page, not from your wallet history.";

const qrCode = () => document.querySelector<HTMLElement>('[data-qr-ecc]');
function expectCodeFor(payload: string, ecc: 'M' | 'H'): void {
  expect(qrCode()?.querySelector('path')?.getAttribute('d')).toBe(drawQr(payload, ecc).path);
}
const requestFor = ({ deposit }: MintedId, amount: number): string =>
  `ethereum:${USDC_ON_BASE}@8453/transfer?address=${deposit.address}&uint256=${String(amount)}`;
const addressGroup = () => screen.getByRole('group', { name: /payment address$/ });

describe('the checkout of a payment that asks for 25 USDC on Base', () => {
  let payment: MintedId;
  beforeAll(async () => {
    payment = await mint();
  });

  it('shows the amount, one address and a QR code, and asks nobody but the network', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    openCheckout(payment, evmNetworkOf(payment), { options: { fetchFn } });

    expect(await screen.findByText('Waiting for your payment')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeDefined();
    expect(screen.getByText('USDC on Base only')).toBeDefined();
    expect(addressesInView()).toEqual([payment.deposit.address]);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(REUSABLE_NOTE)).toBeNull();
    expect(screen.queryByText('What this QR code contains')).toBeNull();
    expect(qrCode()?.dataset['qrEcc']).toBe('M');
    expect(document.title).toBe('Pay 25.00 USDC on Base - zkpay');
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('shows the amount at once, but the address only after checking it', () => {
    openCheckout(payment, { ...evmNetworkOf(payment), getCode: () => new Promise(() => undefined) });

    expect(screen.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeDefined();
    expect(screen.getByText('Your browser compares it with the network before it shows it here.')).toBeDefined();
    expect(pageText()).not.toContain(payment.deposit.address);
  });

  it('keeps open what the payer opened while it still checked the address', async () => {
    const { reader, answer } = slowNetwork(evmNetworkOf(payment));
    openCheckout(payment, reader);
    const help = () => screen.getByText('Paying from an exchange?').closest('details');
    help()?.setAttribute('open', '');

    answer();

    expect(await screen.findByText('Waiting for your payment')).toBeDefined();
    expect(help()?.open).toBe(true);
  });

  it("keeps the recipient's address in the details, as one that nobody should send to", async () => {
    openCheckout(payment, evmNetworkOf(payment));
    await screen.findByText('Waiting for your payment');
    expect(pageText()).not.toContain(MERCHANT);

    await pressOnceThere('Payment details');

    const details = await screen.findByRole('dialog', { name: 'Payment details' });
    expect(within(details).getByText('Final destination - do not send directly here.')).toBeDefined();
    expect(within(details).getByText("The recipient's address can receive this payment.")).toBeDefined();
    expect(details.textContent).toContain(MERCHANT);
    expect(within(details).queryByRole('button', { name: /^Copy .*address/ })).toBeNull();
  });

  it('says in the details when no node could check the recipient', async () => {
    const reader = evmNetworkOf(payment);
    openCheckout(payment, {
      ...reader,
      call: (request: Parameters<Eip155Reader['call']>[0]) =>
        request.stateOverride === undefined ? reader.call(request) : Promise.reject(new Error('not supported')),
    });
    await screen.findByText('Waiting for your payment');

    await pressOnceThere('Payment details');

    expect(await screen.findByText('Destination not checked, because the network gave no answer.')).toBeDefined();
  });

  it('keeps the payment ref and the record for somebody who looks for help or for the details', async () => {
    openCheckout(payment, evmNetworkOf(payment));
    await pressOnceThere('Payment details');

    const details = screen.getByRole('dialog', { name: 'Payment details' });
    expect(within(details).getByText(payment.ref)).toBeDefined();
    expect(within(details).getByRole('link', { name: 'Read-only record' })).toBeDefined();
    expect(pageText().split(payment.ref)).toHaveLength(2);
  });

  describe('when only the balance tells what has arrived', () => {
    it('calls the whole amount seen, and never paid', async () => {
      openCheckout(payment, evmNetworkOf(payment, 25_000_000n));

      expect(await screen.findByRole('heading', { level: 1, name: 'We see your payment: 25.00 USDC' })).toBeDefined();
      expect(pageText()).not.toMatch(/\bPaid\b/);
    });

    it('shows the way to pay again only to somebody who asks for it', async () => {
      openCheckout(payment, evmNetworkOf(payment, 25_000_000n));
      const again = await screen.findByRole('button', { name: 'How to pay again' });
      expect(addressesInView()).toEqual([]);

      fireEvent.click(again);

      expect(addressesInView()).toEqual([payment.deposit.address]);
    });

    it('asks for the rest of an amount that came in part', async () => {
      openCheckout(payment, evmNetworkOf(payment, 20_000_000n));

      expect(await screen.findByRole('heading', { level: 1, name: 'Received 20.00 USDC of 25.00 USDC' })).toBeDefined();
      expect(screen.getByRole('heading', { level: 2, name: 'Left to pay 5.00 USDC' })).toBeDefined();
      press('Wallet QR');
      expectCodeFor(requestFor(payment, 5_000_000), 'M');
    });
  });

  describe('when nobody can compare the address', () => {
    it('holds it back until the payer wants it anyway', async () => {
      openCheckout(payment, SILENT_READER);

      expect((await screen.findByRole('alert')).textContent).toContain('Not cross-checked yet');
      expect(screen.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeDefined();
      expect(payControls()).toHaveLength(0);
      expect(pageText()).not.toContain(payment.deposit.address);

      press('Show the address anyway');

      expect(addressesInView()).toEqual([payment.deposit.address]);
      expect(qrCode()).not.toBeNull();
      expect(screen.getByText('Not cross-checked yet')).toBeDefined();
      expect(screen.queryByRole('alert')).toBeNull();
      expect(document.activeElement).toBe(addressGroup());
    });

    it('asks the network again when the payer presses "Try again"', async () => {
      const { reader, repair } = brokenNetwork(evmNetworkOf(payment));
      openCheckout(payment, reader);
      await screen.findByText('Not cross-checked yet');
      repair();

      press('Try again');

      expect(await screen.findByText('Waiting for your payment')).toBeDefined();
      expect(screen.queryByText('Not cross-checked yet')).toBeNull();
      await focusMovesTo(addressGroup);
    });

    it('keeps the button in place while it asks, and says so when nothing has changed', async () => {
      openCheckout(payment, SILENT_READER);
      await screen.findByText('Not cross-checked yet');
      const button = screen.getByRole('button', { name: 'Try again' });

      press('Try again');

      expect(button.getAttribute('aria-busy')).toBe('true');
      await waitFor(() => {
        expect(button.getAttribute('aria-busy')).toBeNull();
      });
      expect(document.activeElement).toBe(button);
      await hears(/^Not cross-checked yet\. The address was computed on this device only/);
    });

    it('lets the payer choose another source for the network', async () => {
      openCheckout(payment, SILENT_READER);
      await screen.findByText('Not cross-checked yet');

      press('Change network source');

      expect(await screen.findByRole('dialog', { name: 'Change network source' })).toBeDefined();
      expect(screen.getByRole('radiogroup', { name: 'Sources for Base' })).toBeDefined();
    });
  });

  describe('when somebody names another address', () => {
    it('stops the payer and names the source of the other address', async () => {
      openCheckout(payment, createEip155FixtureReader({ deposit: SOMEBODY_ELSE }), {
        options: { rpcOverrideUrls: { [BASE]: ['https://rpc.example.test/v1'] } },
      });

      const stop = await screen.findByRole('alert');
      expect(within(stop).getByRole('heading', { name: "Don't pay" })).toBeDefined();
      expect(stop.textContent).toContain('Answered by: rpc.example.test');
      expect(payControls()).toHaveLength(0);
      expect(pageText()).not.toContain(payment.deposit.address);
    });

    it.each([
      ['another address', SOMEBODY_ELSE],
      ['a text that is no address', 'not-an-address'],
    ])('stops the payer when zkpay names %s', async (_what, depositAddress) => {
      const fetchFn = zkpayKnowing(paymentAnswer(payment, { deposit_address: depositAddress }));
      openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn } });

      expect((await screen.findByRole('alert')).textContent).toContain(
        "The address from zkpay doesn't match the one computed from this link.",
      );
      expect(payControls()).toHaveLength(0);
      expect(pageText()).not.toContain(payment.deposit.address);
    });
  });

  describe('before the payer sends', () => {
    const openWith = (fetchFn: typeof fetch, reader = evmNetworkOf(payment)): void => {
      openCheckout(payment, reader, { apiBaseUrl: API, options: { fetchFn } });
    };
    const answeringTheList =
      (answer: () => Promise<Response>): typeof fetch =>
      (_url, init) =>
        asksSanctionsList(init) ? answer() : Promise.resolve(new Response(null, { status: 404 }));

    it('warns of a recipient on the sanctions list, and leaves the choice to the payer', async () => {
      openWith(answeringTheList(() => Promise.resolve(Response.json({ result: `0x${'1'.padStart(64, '0')}` }))));

      const warning = (await screen.findByText('Warning: recipient address flagged')).closest('[role="alert"]');
      expect(warning?.textContent).toContain(MERCHANT);
      expect(payControls()).not.toHaveLength(0);
    });

    it.each([
      ['has not answered yet', () => new Promise<Response>(() => undefined)],
      ['is down', () => Promise.resolve(new Response(null, { status: 500 }))],
    ])('does not wait for a sanctions list that %s', async (_state, answer) => {
      const list = vi.fn(answer);
      openWith(answeringTheList(list));
      await waitFor(() => {
        expect(list).toHaveBeenCalled();
      });

      expect(payControls()).not.toHaveLength(0);
      expect(screen.queryByText('Warning: recipient address flagged')).toBeNull();
    });

    it("warns when the seller says that the recipient's address is retired", async () => {
      openWith(zkpayKnowing(paymentAnswer(payment, { destination_retired_at: '2026-12-01T10:00:00.000Z' })));

      expect(await screen.findByText('The seller says this address is retired')).toBeDefined();
      expect(payControls()).not.toHaveLength(0);
    });

    it("warns when the recipient's address refuses the money", async () => {
      const reader = evmNetworkOf(payment);
      openWith(zkpayKnowing(paymentAnswer(payment)), {
        ...reader,
        call: (request) =>
          request.stateOverride === undefined ? reader.call(request) : Promise.resolve(Uint8Array.of(0)),
      });

      expect(await screen.findByText("The recipient's address may not take this payment")).toBeDefined();
      expect(payControls()).not.toHaveLength(0);
    });
  });

  describe('once zkpay calls it paid', () => {
    const openPaid = (changes: Partial<Payment>): void => {
      const paid = paymentAnswer(payment, {
        status: 'paid',
        received: { confirmed: '25000000', pending: '0' },
        transfers: [transferAnswer('25000000')],
        ...changes,
      });
      openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn: zkpayKnowing(paid) } });
    };

    it('is a receipt without any way to pay', async () => {
      openPaid({});

      expect(await screen.findByRole('heading', { level: 1, name: 'Paid in full' })).toBeDefined();
      expect(screen.getAllByText(payment.ref)).toHaveLength(1);
      expect(screen.getByRole('link', { name: /0x5e5e\.\.\.5e5e/ }).getAttribute('href')).toBe(
        `https://basescan.org/tx/0x${'5e'.repeat(32)}`,
      );
      expect(payControls()).toHaveLength(0);
    });

    it('repeats nothing that its header says when the exact amount came in', async () => {
      openPaid({});
      await screen.findByRole('heading', { level: 1, name: 'Paid in full' });

      expect(screen.getByText('Paid at')).toBeDefined();
      expect(screen.queryByText('Amount')).toBeNull();
      expect(screen.queryByText('Network')).toBeNull();
    });

    it('says how much came in when that is not the amount in its header', async () => {
      openPaid({ status: 'paid_within_tolerance', received: { confirmed: '24900000', pending: '0' }, tolerance_bps: 100 });

      expect((await screen.findByText('Amount')).nextElementSibling?.textContent).toBe('24.90 USDC');
    });

    it.each([
      ['https://shop.acme.example/thanks', 'Return to shop.acme.example'],
      ['https://münchen.example/done', 'Return to xn--mnchen-3ya.example'],
    ])('leads back to the shop at %s', async (redirectUrl, name) => {
      openPaid({ redirect_url: redirectUrl });

      const link = await screen.findByRole('link', { name });
      expect(link.getAttribute('href')).not.toContain(payment.id);
    });

    it.each([
      'https://1.2.3.4/thanks',
      'https://[::1]/thanks',
      '//evil.example/phish',
      'javascript:alert(1)',
      'http://shop.acme.example/thanks',
      'https://user:pass@shop.acme.example/thanks',
    ])('has no link back to %s', async (redirectUrl) => {
      openPaid({ redirect_url: redirectUrl });

      await screen.findByRole('heading', { name: 'Paid in full' });
      expect(screen.queryByRole('link', { name: /^Return to/ })).toBeNull();
    });

    it.each<[string, Partial<Payment>]>([
      ['a little less than asked', { status: 'paid_within_tolerance' }],
      ['after the price window', { status: 'paid_late' }],
      ['too much', { status: 'overpaid' }],
      ['money that zkpay could not forward yet', { status: 'held', amount_status: 'paid', settlement_status: 'held' }],
    ])('is a receipt that leads back to the shop for a payer who sent %s', async (_what, changes) => {
      openPaid({ redirect_url: 'https://shop.acme.example/thanks', ...changes });

      expect(await screen.findByRole('link', { name: 'Return to shop.acme.example' })).toBeDefined();
      expect(screen.getByRole('button', { name: 'View receipt' })).toBeDefined();
      expect(screen.getByText('Paid at')).toBeDefined();
      expect(screen.getByRole('list', { name: 'Progress of your payment' })).toBeDefined();
    });

    it('says how long a confirmation takes, and how long the payer has waited', async () => {
      openPaid({ status: 'seen' });

      expect(await screen.findByText('A confirmation on Base takes a few seconds.')).toBeDefined();
      expect(screen.getByText(/^Waiting: \d+:\d\d$/)).toBeDefined();
    });

    it('has a receipt to print, to share and to download, with a way back to the shop and no command in sight', async () => {
      const downloaded = catchJsonDownload();
      openPaid({ redirect_url: 'https://shop.acme.example/thanks' });
      await pressOnceThere('View receipt');

      expect(await screen.findByRole('heading', { level: 1, name: 'Receipt' })).toBeDefined();
      expect(screen.getByRole('link', { name: 'Return to shop.acme.example' })).toBeDefined();
      expect(screen.getByRole('button', { name: 'Print or save PDF' })).toBeDefined();
      expect(screen.getByRole('button', { name: 'Copy receipt link' })).toBeDefined();
      expect(pageText()).not.toContain('npx');

      press('Download JSON');
      expect(await downloaded()).toMatchObject({
        payment_id: payment.id,
        verify_command: `${RECOVER_CLI} show ${payment.id}`,
      });
    });

    it('names a transaction once on the receipt, also when it forwarded two coins', async () => {
      const forwarded = { tx_hash: `0x${'7a'.repeat(32)}` };
      openPaid({
        settlement_status: 'forwarded',
        settlements: [settlementAnswer(forwarded), settlementAnswer({ ...forwarded, asset: 'eip155:8453/slip44:60' })],
      });
      await pressOnceThere('View receipt');
      await screen.findByRole('button', { name: 'Print or save PDF' });

      expect(screen.getAllByRole('link', { name: /0x7a7a/ })).toHaveLength(1);
    });

    it.each<[string, Partial<Payment>, readonly string[], string | undefined]>([
      ['has only been seen', { status: 'seen' }, ['Payment seen'], 'Confirmed'],
      ['is paid', {}, ['Payment seen', 'Confirmed'], undefined],
      ['has been sent on', { settlement_status: 'forwarded' }, ['Payment seen', 'Confirmed'], undefined],
    ])('marks what is done, and what comes next, for a payment that %s', async (_what, changes, done, next) => {
      openPaid(changes);

      const steps = within(await screen.findByRole('list', { name: 'Progress of your payment' })).getAllByRole('listitem');
      expect(steps.filter(({ textContent }) => textContent.includes('(done)'))).toHaveLength(done.length);
      expect(steps.slice(0, done.length).map(({ textContent }) => textContent)).toEqual(done.map((step) => `${step}(done)`));
      expect(steps.find((step) => step.ariaCurrent === 'step')?.textContent).toBe(next);
    });

    it('is no receipt while a part is missing', async () => {
      openPaid({
        status: 'partial',
        received: { confirmed: '20000000', pending: '0' },
        redirect_url: 'https://shop.acme.example/thanks',
      });

      await screen.findByRole('heading', { level: 1, name: /20\.00 USDC/ });
      expect(screen.queryByRole('link', { name: /^Return to/ })).toBeNull();
      expect(screen.queryByRole('button', { name: 'View receipt' })).toBeNull();
      expect(screen.queryByRole('list', { name: 'Progress of your payment' })).toBeNull();
    });

    it.each<[string, Partial<Payment>]>([
      ['nothing is paid', { status: 'waiting', received: { confirmed: '0', pending: '0' }, transfers: [] }],
      ['a part is missing', { status: 'partial', received: { confirmed: '20000000', pending: '0' } }],
      ['it is not confirmed yet', { status: 'seen', received: { confirmed: '0', pending: '25000000' } }],
    ])('has no receipt, also for a link that asks for one, while %s', async (_what, changes) => {
      const fetchFn = zkpayKnowing(paymentAnswer(payment, changes));
      openPage(`/p/${payment.id}#view=receipt`, {
        apiBaseUrl: API,
        options: { openReader: () => evmNetworkOf(payment), fetchFn },
      });

      expect(await screen.findByRole('button', { name: 'Problem with your payment?' })).toBeDefined();
      expect(screen.queryByText('Receipt')).toBeNull();
    });
  });
});

describe('the checkout of a payment on a network that tells whether an address can be trusted', () => {
  it.each([
    ['Solana', SOLANA, createSolanaFixtureReader()],
    ['Sui', SUI, createSuiFixtureReader()],
  ])('keeps the terms and hides every way to pay while %s gives no answer', async (name, network, repaired) => {
    const payment = await mint({ network });
    const { reader, repair } = brokenNetwork(repaired);
    openCheckout(payment, reader);

    expect(await screen.findByText(`Can't reach the ${name} network right now.`)).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeDefined();
    expect(screen.getByRole('button', { name: 'Change network source' })).toBeDefined();
    expect(payControls()).toHaveLength(0);
    expect(pageText()).not.toContain(payment.deposit.address);

    repair();
    press('Try again');

    expect(await screen.findByText('Waiting for your payment')).toBeDefined();
    expect(addressesInView()).toEqual([payment.deposit.address]);
    await focusMovesTo(addressGroup);
  });

  it.each([
    [SOLANA, createSolanaFixtureReader()],
    [SUI, createSuiFixtureReader()],
  ])('has the bare address in the QR code on %s, and says who computed it', async (network, reader) => {
    const payment = await mint({ network });
    openCheckout(payment, reader);

    expect(await screen.findByText('Waiting for your payment')).toBeDefined();
    expect(screen.getByText(/^Computed on this device from the payment link/)).toBeDefined();
    press('Wallet QR');
    expectCodeFor(payment.deposit.address, 'H');
  });

  it.each(OTHER_CONTRACTS)(
    'tells the payer not to pay when the contract on $network is not the one of zkpay',
    async ({ id, advice, reader }) => {
      openCheckout({ id }, reader);

      expect(await screen.findByRole('heading', { level: 1, name: "Don't pay" })).toBeDefined();
      expect(screen.getByText(advice)).toBeDefined();
      expect(payControls()).toHaveLength(0);
      expect(addressesInView()).toEqual([]);
    },
  );

  it.each([
    ['Solana', SOLANA, createSolanaFixtureReader({ upgradeable: true })],
    ['Sui', SUI, createSuiFixtureReader({ packageId: `0x${'9'.repeat(64)}` })],
  ])('offers another source when this one shows another contract on %s', async (name, network, reader) => {
    const payment = await mint({ network });
    openCheckout(payment, reader);

    expect(await screen.findByRole('heading', { level: 1, name: "Don't pay" })).toBeDefined();
    expect(screen.getByText(new RegExp(`^A source for the ${name} network doesn't confirm the zkpay contract`))).toBeDefined();
    expect(pageText()).not.toContain(payment.deposit.address);

    press('Change network source');

    expect(await screen.findByText(`This page reads ${name} through one of these sources.`)).toBeDefined();
  });

  describe('on Solana', () => {
    it('says how small a payment to an empty address may be', async () => {
      const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
      openCheckout(payment, createSolanaFixtureReader());

      expect(await screen.findByText(/^This payment must be at least 0\.0003313 SOL/)).toBeDefined();
    });

    it("names the network's own minimum when the recipient already has an account", async () => {
      const payment = await mint({ network: SOLANA, asset: 'SOL', amount: 10_000_000n });
      const getBalance = (address: string): Promise<bigint> => Promise.resolve(address === SOL_DEST ? 1_000_000n : 0n);
      openCheckout(payment, { ...createSolanaFixtureReader(), getBalance });

      expect(await screen.findByText(/^Send at least 0\.0003296 SOL/)).toBeDefined();
    });

    it('has these costs from the network, where they can change', async () => {
      const fetchFn: typeof fetch = () => Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: 2_039_280 }));
      openCheckout(await mint({ network: SOLANA }), createSolanaFixtureReader(), { options: { fetchFn } });

      expect(await screen.findByText(/^Your wallet also pays about 0\.00204 SOL to open this address's USDC account/)).toBeDefined();
    });

    it('knows that the account of a Token-2022 token costs more', async () => {
      const value = encodeSolanaAssetTerm('token-2022', '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo');
      const inSol = await mint({ network: SOLANA, asset: 'SOL', amount: null });
      openCheckout({ id: withTerm(inSol, { tag: CORE_TERM_TAGS.asset, value }) }, createSolanaFixtureReader());

      expect(await screen.findByText(/^Your wallet also pays about 0\.00077 SOL to open this address's/)).toBeDefined();
    });

    it('says what the first payer of a token pays on top', async () => {
      openCheckout(await mint({ network: SOLANA }), createSolanaFixtureReader());

      expect(await screen.findByText('Waiting for your payment')).toBeDefined();
      expect(screen.getByText(ACCOUNT_COST)).toBeDefined();
    });

    it('has these notes in place before the network answers, and drops the one that turns out wrong', async () => {
      const payment = await mint({ network: SOLANA });
      const tokenAccount = { lamports: 754_000n, owner: SOL_DEST, executable: false, data: new Uint8Array(165) };
      const hasTokenAccount = createSolanaFixtureReader({
        getOtherAccount: (address) => (address === payment.deposit.extras['depositAta'] ? tokenAccount : null),
      });
      const { reader, answer } = slowNetwork(hasTokenAccount);
      openCheckout(payment, reader);

      expect(screen.getByText(/^Computed on this device from the payment link/)).toBeDefined();
      expect(screen.getByText(ACCOUNT_COST)).toBeDefined();

      answer();

      await waitFor(() => {
        expect(screen.queryByText(ACCOUNT_COST)).toBeNull();
      });
    });
  });
});

describe('the checkout of a payment that takes any amount', () => {
  it('lets the payer type while it still checks the address', async () => {
    const payment = await mint({ amount: null });
    const { reader, answer } = slowNetwork(evmNetworkOf(payment));
    openCheckout(payment, reader);
    fireEvent.click(screen.getByRole('button', { name: 'Set a specific amount' }));
    const field = screen.getByLabelText<HTMLInputElement>('How much are you paying?');
    field.focus();
    fireEvent.change(field, { target: { value: '12.5' } });

    answer();

    expect(await screen.findByText('Checking')).toBeDefined();
    expect(document.activeElement).toBe(field);
    expect(field.value).toBe('12.5');
  });

  it('puts the amount that the payer types into the QR code', async () => {
    const payment = await mint({ amount: null });
    openCheckout(payment, evmNetworkOf(payment));
    await screen.findByText('Checking');
    expect(screen.getByRole('heading', { level: 1, name: 'Send any amount of USDC' })).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Set a specific amount' }));
    fireEvent.change(screen.getByLabelText('How much are you paying?'), { target: { value: '12.5' } });
    press('Wallet QR');

    expectCodeFor(requestFor(payment, 12_500_000), 'M');
    expect(screen.getByRole('img', { name: 'Scan with your wallet. Send exactly 12.50 USDC on Base.' })).toBeDefined();
  });

  it('tells the payer where to copy an address that they may use again', async () => {
    openCheckout(await mint({ amount: null }), SILENT_READER);

    expect(screen.getByText(REUSABLE_NOTE)).toBeDefined();
  });

  it('lists what has arrived, newest first, because each payer has to find their own', async () => {
    const payment = await mint({ amount: null });
    const answer = paymentAnswer(payment, {
      kind: 'per_customer',
      amount: null,
      status: 'arrivals',
      received: { confirmed: '30000000', pending: '0' },
      transfers: [
        transferAnswer('10000000', { block_time: '2026-12-18T10:00:00Z' }),
        transferAnswer('20000000', { block_time: '2026-12-18T11:00:00Z', source: 'log:13' }),
        transferAnswer('1', { status: 'dropped', block_time: '2026-12-18T12:00:00Z', source: 'log:14' }),
      ],
    });
    openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn: zkpayKnowing(answer) } });

    const heading = await screen.findByRole('heading', { name: 'Payments received' });
    const arrivals = within(heading.closest('[data-slot="card"]') as HTMLElement).getAllByRole('listitem');
    expect(arrivals.map(({ textContent }) => textContent.slice(0, 10))).toEqual(['20.00 USDC', '10.00 USDC']);
    expect(addressesInView()).toEqual([payment.deposit.address]);
  });

  it.each([
    ['ETH', true],
    ['USDC', false],
  ])('says for %s whether a service may send with too little gas: %s', async (asset, isNoted) => {
    const payment = await mint({ asset, amount: null });
    openCheckout(payment, evmNetworkOf(payment));
    await screen.findByText('Checking');

    expect(pageText().includes('A few services send with too little gas.')).toBe(isNoted);
  });
});

describe('the checkout of a link with something this page does not know', () => {
  it('shows smallest units and the address of a token that the registry does not list', async () => {
    const token = '0x1111111111111111111111111111111111111111';
    const payment = await mint({ asset: { address: token, decimals: 6 }, amount: 42_000_000n });
    openCheckout(payment, evmNetworkOf(payment));

    await screen.findByText('Waiting for your payment');
    expect(screen.getByRole('heading', { level: 1, name: 'Send 42,000,000 smallest units' })).toBeDefined();
    expect(screen.getByText('Unknown token on Base only')).toBeDefined();
    expect(screen.getByText('42000000')).toBeDefined();
    expect(screen.getByText(token)).toBeDefined();
  });

  it('refuses to say what to send when the link has terms that it does not understand', async () => {
    const id = withTerm(await mint(), { tag: 0x80, value: Uint8Array.of(1) });
    openPage(`/p/${id}`);

    expect(screen.getByRole('heading', { name: "This payment has terms this page doesn't understand" })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Read-only record' }).getAttribute('href')).toBe(`/x/${id}`);
    expect(payControls()).toHaveLength(0);
  });

  it('leads to the record of a payment whose network it cannot compute an address for', () => {
    openPage(`/p/${NEAR_PAYMENT_ID}`);

    expect(screen.getByRole('heading', { name: "This page can't compute the address of this payment yet" })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Read-only record' })).toBeDefined();
  });

  it.each([
    ['was cut off', 'This payment link is damaged', (id: string) => id.slice(0, -4)],
    ['mixes cases', 'This link mixes upper and lower case letters', (id: string) => `${id.slice(0, -20)}${id.slice(-20).toUpperCase()}`],
  ])('has nothing to offer for a link that %s but the advice to copy it again', async (_what, heading, spoil) => {
    const { id } = await mint();
    openPage(`/p/${spoil(id)}`);

    expect(screen.getByRole('heading', { name: heading })).toBeDefined();
    expect(within(screen.getByRole('alert')).queryByRole('link')).toBeNull();
  });
});

it.each([
  ['2099-12-31T12:00:00Z', /^Price held until .*2099/],
  ['2020-01-01T12:00:00Z', /^The seller's price hold has ended\. Your payment still arrives/],
])('says how long the price of a payment is held: until %s', async (until, line) => {
  const { id } = await mint({ quoteExpiry: new Date(until) });
  openPage(`/p/${id}`);

  expect(screen.getByText(line)).toBeDefined();
});

it('never ends the price hold of a payment that has none, however far away it is', async () => {
  const farAway = { tag: CORE_TERM_TAGS.quoteExpiry, value: new Uint8Array(8).fill(0xff) };

  openPage(`/p/${withTerm(await mint(), farAway)}`);

  expect(screen.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeDefined();
  expect(pageText()).not.toMatch(/Price held until|price hold has ended/);
});

it('says that the price hold has ended as soon as it does', async () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date('2026-06-01T12:00:00Z'));
    const { id } = await mint({ quoteExpiry: new Date('2026-06-01T12:00:05Z') });
    openPage(`/p/${id}`);

    expect(screen.getByText(/^Price held until/)).toBeDefined();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_100);
    });

    expect(screen.getByText(/^The seller's price hold has ended\. Your payment still arrives/)).toBeDefined();
  } finally {
    vi.useRealTimers();
  }
});

it('warns of a recipient on the sanctions list before the address is checked', async () => {
  const payment = await mint();
  const { reader } = slowNetwork(evmNetworkOf(payment));
  const fetchFn: typeof fetch = (_url, init) =>
    Promise.resolve(
      Response.json({
        jsonrpc: '2.0',
        id: 1,
        result: asksSanctionsList(init) ? `0x${'1'.padStart(64, '0')}` : `0x${'0'.repeat(64)}`,
      }),
    );
  openCheckout(payment, reader, { apiBaseUrl: API, options: { fetchFn } });

  expect(await screen.findByText(/on a sanctions list/)).toBeDefined();
  expect(screen.getByText('Your browser compares it with the network before it shows it here.')).toBeDefined();
});

it('takes the time of "Paid at" only from confirmed transfers of the right coin', async () => {
  const payment = await mint();
  const answer = paymentAnswer(payment, {
    status: 'paid',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [
      transferAnswer('25000000', { block_time: '2026-04-01T10:00:00Z', status: 'confirmed', match: 'expected' }),
      transferAnswer('1000000', {
        asset: 'eip155:8453/slip44:60',
        block_time: '2026-04-02T15:00:00Z',
        source: 'log:13',
        status: 'confirmed',
        match: 'wrong_asset',
      }),
      transferAnswer('500000', { block_time: '2026-04-03T18:00:00Z', source: 'log:14', status: 'detected', match: 'expected' }),
    ],
  });
  openCheckout(payment, evmNetworkOf(payment), { apiBaseUrl: API, options: { fetchFn: zkpayKnowing(answer) } });

  expect(await screen.findByRole('heading', { level: 1, name: 'Paid in full' })).toBeDefined();
  const paidAt = screen.getByText('Paid at', { selector: 'dt' }).nextElementSibling?.textContent ?? '';
  expect(paidAt).toContain('2026');
  expect(paidAt).not.toContain('Apr 2');
  expect(paidAt).not.toContain('Apr 3');
});

it('gives the status dot a system colour for forced colours', async () => {
  const payment = await mint();
  openCheckout(payment, evmNetworkOf(payment));
  const status = await screen.findByText('Waiting for your payment');
  const dot = status.closest('[data-slot="status-line"]')?.querySelector('[class*="forced-colors:bg-[CanvasText]"]');
  expect(dot).not.toBeNull();
});

it.each([
  ['Solana', SOLANA, createSolanaFixtureReader(), '1'.repeat(64)],
  ['Sui', SUI, createSuiFixtureReader(), '1'.repeat(32)],
])('keeps the paid receipt on %s when a later check finds the network silent', async (_name, network, healthy, txHash) => {
  const payment = await mint({ network });
  const { readPaymentTerms } = await import('../pipeline.ts');
  const reading = readPaymentTerms(payment.id);
  if (!reading.ok) throw new Error(reading.stop.kind);
  const { display, destination } = reading.terms;
  let isSilent = false;
  const paid = paymentAnswer(payment, {
    network: display.caip2,
    asset: display.caip19,
    destination: `${display.caip2}:${destination}`,
    status: 'paid',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000', { network: display.caip2, asset: display.caip19 })],
  });
  const zkpayFetch = zkpayKnowing(paid);
  const fetchFn: typeof fetch = (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith(API)) return zkpayFetch(input, init);
    if (isSilent) return Promise.reject(new TypeError('network down'));
    return zkpayFetch(input, init);
  };
  openPage(`/p/${payment.id}`, {
    apiBaseUrl: API,
    options: { openReader: () => (isSilent ? SILENT_READER : healthy), fetchFn },
  });

  expect(await screen.findByRole('heading', { level: 1, name: 'Paid in full' })).toBeDefined();

  isSilent = true;
  await pressOnceThere('Problem with your payment?');
  await pressOnceThere('I sent it, but nothing shows');
  fireEvent.change(screen.getByLabelText(/Transaction/i), { target: { value: txHash } });
  press('Check transaction');
  await pressOnceThere('Change network source');
  await pressOnceThere('Use this source');

  await waitFor(() => {
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  expect(screen.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeDefined();
  expect(payControls()).toHaveLength(0);
});
