// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { CORE_TERM_TAGS, decodeId, encodeId } from '@zkpay/core';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { formatSolanaAddress } from '@zkpay/sdk/solana';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  SOL_PROGRAM_DATA_ID,
  SOL_PROGRAM_ID,
  SUI_PACKAGE_ID,
  SUI_REGISTRY_ID,
  brokenNetwork,
  createEip155FixtureReader,
  createSolanaFixtureReader,
  createSuiFixtureReader,
  slowNetwork,
} from '../../../test/chain-fixtures.ts';
import {
  addressesInView,
  focusMovesTo,
  hears,
  pageText,
  payControls,
  press,
  pressOnceThere,
} from '../../../test/page.ts';
import { paymentAnswer, settlementAnswer, transferAnswer, zkpayKnowing } from '../../../test/payment-answer.ts';
import {
  MERCHANT,
  NEAR_PAYMENT_ID,
  SOLANA,
  SUI,
  evmNetworkOf,
  mint,
  withTerm,
} from '../../../test/payments.ts';
import { openPage } from '../../../test/render.tsx';
import { REPLACED_PAYMENTS } from '../../../test/testnet-payments.ts';
import { evmWallet, installEvmWallet } from '../../../test/wallets.ts';
import { saveCustomRpcUrl } from '../../rpc.ts';
import { listWatchEntries, removeWatchEntry } from '../watch/watch-store.ts';

const API = 'https://api.example.test';
const LOCAL_PARTS = ['summary', 'payment-address', 'bound-destination', 'balances', 'history', 'receive-card', 'anatomy'];
const SOMEBODY_ELSE = '0x000000000000000000000000000000000000dEaD';

const part = (name: string) => screen.getByTestId(`explorer-record-${name}`);
const isOpen = (name: string) => part(name).querySelector('details')?.open;
const addressGroup = () => screen.getByRole('group', { name: /payment address$/ });
const fact = (name: string) => screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;

function openRecord(id: string, reader: unknown, state = ''): void {
  openPage(`/x/${id}${state}`, { options: { openReader: () => reader } });
}

function openWithZkpay(id: string, reader: unknown, fetchFn: typeof fetch): void {
  openPage(`/x/${id}`, { apiBaseUrl: API, options: { openReader: () => reader, fetchFn } });
}

let payment: MintedId;
beforeAll(async () => {
  payment = await mint();
});

afterEach(async () => {
  localStorage.clear();
  vi.unstubAllGlobals();
  for (const { key } of await listWatchEntries()) await removeWatchEntry(key);
});

describe('the record of a payment', () => {
  it('shows what was asked for, both addresses and what the payment address holds', async () => {
    openRecord(payment.id, evmNetworkOf(payment, 10_000_000n));

    expect(await screen.findByText('zkpay contract verified')).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Payment record 25.00 USDC' })).toBeDefined();
    expect(addressesInView()).toEqual([payment.deposit.address, MERCHANT]);
    expect(within(part('bound-destination')).getByText('Final destination - do not send directly here.')).toBeDefined();
    expect(fact('At the payment address now')).toMatch(/^10\.00 USDC/);
    expect(fact('Read from')).toContain('mainnet.base.org');
    expect(document.title).toBe('Payment record - zkpay');
  });

  it('has everything that the link itself tells in place before the network answers', async () => {
    const { reader, answer } = slowNetwork(evmNetworkOf(payment));
    openRecord(payment.id, reader);

    expect(screen.getByRole('heading', { level: 1, name: 'Payment record 25.00 USDC' })).toBeDefined();
    expect(screen.getByText('Checking the zkpay contract')).toBeDefined();
    expect(screen.getByRole('button', { name: 'Change network source' })).toBeDefined();
    expect(part('receive-card').textContent).toContain('Send 25.00 USDC');
    expect(within(part('receive-card')).getByRole('link', { name: 'Open the checkout' })).toBeDefined();
    expect(addressesInView()).toEqual([MERCHANT]);

    answer();

    expect(await screen.findByText('zkpay contract verified')).toBeDefined();
    expect(screen.queryByText('Checking the zkpay contract')).toBeNull();
    expect(addressesInView()).toContain(payment.deposit.address);
  });

  it('never asks for a wallet', async () => {
    const wallet = evmWallet(8453, () => '');
    installEvmWallet('MetaMask', wallet);
    openRecord(payment.id, evmNetworkOf(payment));

    await screen.findByText('zkpay contract verified');
    expect(screen.queryByRole('button', { name: /MetaMask/ })).toBeNull();
    expect(screen.queryByRole('link', { name: /Forward/ })).toBeNull();
    expect(wallet.asked).toEqual([]);
  });

  it('has everything in one JSON text to copy', async () => {
    const written = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText: written } });
    openRecord(payment.id, evmNetworkOf(payment, 10_000_000n));
    await screen.findByText('zkpay contract verified');

    press('Copy summary');

    expect(JSON.parse(written.mock.calls[0]?.[0] ?? '')).toMatchObject({
      ref: payment.ref,
      digest: payment.digest,
      scheme: 'eip155/1',
      network: 'eip155:8453',
      symbol: 'USDC',
      expected_amount_atomic: '25000000',
      on_chain_balance_atomic: '10000000',
      payment_address: payment.deposit.address,
      bound_destination: MERCHANT,
      cross_check: 'checked',
      api_status: null,
    });
  });

  it('has the end of a price hold in that text as a date and in seconds', async () => {
    const written = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText: written } });
    const held = await mint({ quoteExpiry: new Date('2099-12-31T12:00:00Z') });
    openRecord(held.id, evmNetworkOf(held));
    await screen.findByText('zkpay contract verified');

    press('Copy summary');

    expect(JSON.parse(written.mock.calls[0]?.[0] ?? '')).toMatchObject({
      quote_expiry: '2099-12-31T12:00:00.000Z',
      quote_expiry_seconds: '4102401600',
    });
  });

  it('helps to pay as long as money is missing', async () => {
    openRecord(payment.id, evmNetworkOf(payment, 10_000_000n));

    const receive = within(await screen.findByTestId('explorer-record-receive-card'));
    expect(await receive.findByRole('heading', { name: 'Left to pay 15.00 USDC' })).toBeDefined();
    expect(isOpen('receive-card')).toBe(true);
    expect(receive.getByRole('link', { name: 'Open the checkout' }).getAttribute('href')).toBe(`/p/${payment.id}`);
    expect(within(part('payment-address')).getByRole('button', { name: /^Copy/ })).toBeDefined();
  });

  it('lets nobody copy the address of a payment that zkpay calls paid', async () => {
    localStorage.setItem('zkpay.explorer.history', 'on');
    const answer = paymentAnswer(payment, { status: 'paid', received: { confirmed: '25000000', pending: '0' } });
    openWithZkpay(payment.id, evmNetworkOf(payment), zkpayKnowing(answer));

    expect(await screen.findByText('Paid', { selector: '[data-source="api"]' })).toBeDefined();
    expect(fact('Received in total')).toBe('25.00 USDC');
    expect(within(part('payment-address')).queryByRole('button', { name: /^Copy/ })).toBeNull();
    expect(isOpen('receive-card')).toBe(false);
  });

  it('says that the network is silent instead of showing a balance of zero, and leaves balance out of the summary', async () => {
    const written = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    vi.stubGlobal('navigator', { clipboard: { writeText: written } });
    openRecord(payment.id, SILENT_READER);

    expect(await screen.findByText('Base gave no answer')).toBeDefined();
    expect(fact('At the payment address now')).not.toContain('0.00');

    press('Copy summary');
    const summary = JSON.parse(written.mock.calls[0]?.[0] ?? '') as Record<string, unknown>;
    expect(summary['on_chain_balance_atomic']).toBeUndefined();
    expect(summary['on_chain_balance_status']).toBe('unavailable');
  });

  it('shows both forms in which Sui keeps money', async () => {
    const onSui = await mint({ network: SUI });
    openRecord(onSui.id, {
      ...createSuiFixtureReader(),
      getBalance: () =>
        Promise.resolve({ totalBalance: 25_000_000n, coinObjectsBalance: 15_000_000n, addressBalance: 10_000_000n }),
      listCoins: () =>
        Promise.resolve([
          {
            coinObjectId: `0x${'1'.repeat(64)}`,
            version: '1',
            digest: '11111111111111111111111111111111',
            balance: 15_000_000n,
          },
        ]),
    });

    await screen.findByText('zkpay contract verified');
    const forms = within(part('balances')).getAllByRole('listitem');
    expect(forms.map(({ textContent }) => textContent)).toEqual([
      'Coin objects: 15.00 USDC',
      'Address balance: 10.00 USDC',
    ]);
    expect(fact('At the payment address now')).toMatch(/^25\.00 USDC/);
    expect(pageText()).not.toContain('sui:pay');
  });
});

describe('the address in the record', () => {
  it('stays hidden, with every help to pay, until the visitor asks for it unchecked', async () => {
    openRecord(payment.id, createEip155FixtureReader());

    await screen.findByText('Not cross-checked yet');
    expect(pageText()).not.toContain(payment.deposit.address);
    expect(screen.queryByTestId('explorer-record-receive-card')).toBeNull();

    press('Show the address anyway');

    expect(addressesInView()).toContain(payment.deposit.address);
    expect(document.activeElement).toBe(addressGroup());
    expect(part('receive-card')).toBeDefined();
  });

  it('takes the focus when another attempt could check it', async () => {
    const { reader, repair } = brokenNetwork(evmNetworkOf(payment));
    openRecord(payment.id, reader);
    await screen.findByText('Not cross-checked yet');
    repair();

    press('Try again');

    await focusMovesTo(addressGroup);
  });

  it.each([
    ['Solana', SOLANA, createSolanaFixtureReader()],
    ['Sui', SUI, createSuiFixtureReader()],
  ])('needs an answer of %s, without which only the terms are left', async (name, network, repaired) => {
    const { id, deposit } = await mint({ network });
    const { reader, repair } = brokenNetwork(repaired);
    openRecord(id, reader);

    expect(await screen.findByText(`Can't reach the ${name} network right now.`)).toBeDefined();
    expect(screen.getByRole('heading', { level: 1, name: 'Payment record 25.00 USDC' })).toBeDefined();
    expect(pageText()).not.toContain(deposit.address);

    repair();
    press('Try again');

    await focusMovesTo(addressGroup);
    expect(screen.getByText('zkpay contract verified')).toBeDefined();
    expect(addressesInView()).toContain(deposit.address);
  });

  it.each(REPLACED_PAYMENTS)(
    'never appears when the contract on $network is not the one of zkpay',
    async ({ id, deposit, reason, reader }) => {
      openRecord(id, reader);

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toMatch(/^Don't send anything to an address from this record/);
      expect(alert.textContent).toMatch(/contract that (isn't zkpay's|this record names isn't on zkpay's list)\./);
      expect(fact('Contract check failed with')).toBe(reason);
      expect(pageText()).not.toContain(deposit);
      expect(payControls()).toHaveLength(0);
    },
  );

  it('never appears when the network names another one', async () => {
    openRecord(payment.id, createEip155FixtureReader({ deposit: SOMEBODY_ELSE }));

    expect(await screen.findByRole('heading', { level: 1, name: "Don't pay" })).toBeDefined();
    expect(pageText()).not.toContain(payment.deposit.address);
    expect(screen.getByRole('link', { name: 'Back to the explorer' }).getAttribute('href')).toBe('/x');
  });
});

describe('the record of a payment that this page reads only in part', () => {
  it('works for one with unknown terms, but never says how to pay it', async () => {
    const id = withTerm(payment, { tag: 0x80, value: Uint8Array.of(1) });
    openRecord(id, createEip155FixtureReader());
    await screen.findByText('Not cross-checked yet');
    press('Show the address anyway');

    expect(screen.getByText(/^This payment has terms this page doesn't understand/)).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'How to pay' })).toBeNull();
    expect(fact('Unknown terms')).toBe('0x80! 0x01');
  });

  it.each([
    ['whose address it cannot compute', NEAR_PAYMENT_ID, 'near/1'],
    [
      'that it has never heard of',
      encodeId({ ...decodeId(NEAR_PAYMENT_ID).fields, family: 0x7e }),
      '0x7e/1',
    ],
  ])('shows the parts of the id of a network %s', async (_network, id, scheme) => {
    openRecord(id, undefined);

    expect(await screen.findByRole('heading', { level: 1, name: 'Payment record' })).toBeDefined();
    expect(screen.getByRole('alert').textContent).toMatch(/^This page can't compute the address of this payment yet/);
    expect(fact('Scheme')).toBe(scheme);
    expect(isOpen('anatomy')).toBe(true);
  });

  it('shows a price hold that ends after the calendar does', async () => {
    const id = withTerm(payment, { tag: CORE_TERM_TAGS.quoteExpiry, value: new Uint8Array(8).fill(0xff) });
    openRecord(id, createEip155FixtureReader());

    await screen.findByText('Not cross-checked yet');
    expect(fact('Price held until')).toBe('18446744073709551615 s');
  });

  it('refuses a damaged id', async () => {
    openRecord(payment.id.slice(0, -4), undefined);

    expect(await screen.findByRole('heading', { level: 1, name: 'This payment link is damaged' })).toBeDefined();
    expect(screen.getByRole('link', { name: 'Back to the explorer' })).toBeDefined();
  });
});

it('says how small a payment may be on a Solana network that only the visitor has a node for', async () => {
  const { fields } = decodeId((await mint({ network: SOLANA, asset: 'SOL', amount: null })).id);
  const networkRef = new Uint8Array(32).fill(5);
  const genesisHash = formatSolanaAddress(networkRef);
  saveCustomRpcUrl(`solana:${genesisHash.slice(0, 32)}`, 'https://node.example.test');

  openRecord(encodeId({ ...fields, networkRef }), createSolanaFixtureReader({ genesisHash }));

  expect(await screen.findByText(/^This payment must be at least 0\.0003313 Native coin /)).toBeDefined();
});

describe('the technical details', () => {
  it.each([
    [
      'the Solana program',
      SOLANA,
      createSolanaFixtureReader(),
      { Program: SOL_PROGRAM_ID, 'Program data': SOL_PROGRAM_DATA_ID, 'Can it be changed?': 'No. The program has no upgrade authority.' },
      `solana-verify get-program-hash ${SOL_PROGRAM_ID}`,
    ],
    [
      'the Sui package',
      SUI,
      createSuiFixtureReader(),
      { Package: SUI_PACKAGE_ID, 'Registry object': SUI_REGISTRY_ID, 'Can it be changed?': 'No. The package is immutable.' },
      `sui client object ${SUI_REGISTRY_ID}`,
    ],
  ])('name %s, and how to check it without this page', async (_contract, network, reader, facts, command) => {
    openRecord((await mint({ network })).id, reader);

    await screen.findByTestId('explorer-record-anchor-details');
    for (const [name, value] of Object.entries(facts)) expect(fact(name)).toBe(value);
    expect(screen.getAllByRole('code').map(({ textContent }) => textContent)).toContain(command);
  });

  it('are open for a link that points at them', async () => {
    openRecord(payment.id, evmNetworkOf(payment), '#open=anatomy');
    await screen.findByText('zkpay contract verified');
    expect(isOpen('anatomy')).toBe(true);

    cleanup();
    openRecord(payment.id, evmNetworkOf(payment));
    await screen.findByText('zkpay contract verified');
    expect(isOpen('anatomy')).toBe(false);
  });
});

describe('the history from zkpay', () => {
  const turnOn = async (): Promise<void> => {
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Use zkpay for faster history' }));
  };
  const listOf = (heading: string) => within(screen.getByRole('region', { name: heading }));
  const expectLocalParts = (): void => {
    expect(LOCAL_PARTS.map((name) => part(name).dataset['source'])).toEqual(LOCAL_PARTS.map(() => 'local'));
  };

  it('is asked for only when the visitor wants it, and everything else works without', async () => {
    const fetchFn = vi.fn<typeof fetch>();
    openWithZkpay(payment.id, evmNetworkOf(payment), fetchFn);

    await screen.findByText('zkpay contract verified');
    expectLocalParts();
    expect(screen.queryByTestId('explorer-record-api-history')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('lists transfers, forwards and unknown tokens, each marked as coming from zkpay', async () => {
    const unknownToken = `0x${'99'.repeat(20)}`;
    const answer = paymentAnswer(payment, {
      transfers: [
        transferAnswer('25000000'),
        transferAnswer('777', { asset: `eip155:8453/erc20:${unknownToken}`, match: 'unknown_asset' }),
        transferAnswer('13000000', { status: 'dropped' }),
      ],
      settlements: [settlementAnswer(), settlementAnswer({ kind: 'deferred', merchant_amount: '5000000', fee_amount: '0' })],
    });
    openWithZkpay(payment.id, evmNetworkOf(payment), zkpayKnowing(answer));
    await turnOn();

    expect(await screen.findByRole('region', { name: 'Transfers, from zkpay' })).toBeDefined();
    expect(part('api-history').dataset['source']).toBe('api');
    expect(listOf('Transfers, from zkpay').getAllByRole('listitem')).toHaveLength(1);
    expect(listOf('Transfers, from zkpay').getByText('25.00 USDC')).toBeDefined();
    const [deferred, forwarded] = listOf('Forwards, from zkpay').getAllByRole('listitem');
    expect(forwarded?.textContent).toMatch(/24\.875 USDC.*Sent to the recipient/);
    expect(forwarded?.textContent).not.toContain('zkpay fee');
    expect(deferred?.textContent).toMatch(/5\.00 USDC.*Could not be forwarded/);
    expect(deferred?.textContent).not.toContain('zkpay fee');
    const [unknown] = within(part('unknown-tokens')).getAllByRole('listitem');
    expect(unknown?.textContent).toMatch(/^777 smallest units/);
    expect(unknown?.textContent).toContain(unknownToken);
    expect(unknown?.textContent).not.toContain('USDC');
  });

  it('shows the type of an unlisted Sui coin with colons, not with %3A', async () => {
    const onSui = await mint({ network: SUI });
    const encodedCoin = '0xabc%3A%3Afoo%3A%3AFOO';
    const answer = paymentAnswer(onSui, {
      transfers: [transferAnswer('500', { network: SUI, asset: `sui:mainnet/coin:${encodedCoin}`, match: 'unknown_asset' })],
    });
    openWithZkpay(onSui.id, createSuiFixtureReader(), zkpayKnowing(answer));
    await turnOn();

    const unknownSection = await screen.findByTestId('explorer-record-unknown-tokens');
    const [unknown] = await within(unknownSection).findAllByRole('listitem');
    expect(unknown?.textContent).toContain('0xabc::foo::FOO');
    expect(unknown?.textContent).not.toContain('%3A%3A');
  });

  it('lists a transfer that has not been forwarded yet, and says when it is another coin', async () => {
    const answer = paymentAnswer(payment, {
      transfers: [
        transferAnswer('25000000'),
        transferAnswer('20000000000000000', { asset: 'eip155:8453/slip44:60', match: 'wrong_asset' }),
      ],
    });
    openWithZkpay(payment.id, evmNetworkOf(payment), zkpayKnowing(answer));
    await turnOn();

    expect(await screen.findByRole('region', { name: 'Transfers, from zkpay' })).toBeDefined();
    const [other, expected] = listOf('Transfers, from zkpay').getAllByRole('listitem');
    expect(expected?.textContent).not.toContain('Different coin');
    expect(other?.textContent).toMatch(/^0\.02 ETH.*Different coin/);
    expect(screen.queryByRole('region', { name: 'Forwards, from zkpay' })).toBeNull();
  });

  const failing: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'));
  const knowing = (changes: Partial<Payment>) => zkpayKnowing(paymentAnswer(payment, changes));
  it.each([
    ['cannot be reached', () => failing, "Couldn't reach zkpay for faster history. This page shows only what the network says."],
    ['does not know the payment', () => knowing({ id: 'zkpay1other' }), "zkpay doesn't know this payment, so it has no history of it."],
    ['has seen no transfer', () => knowing({}), 'No transfers recorded yet.'],
    [
      'has only seen a transfer that the network took back',
      () => knowing({ transfers: [transferAnswer('25000000', { status: 'dropped' })] }),
      'No transfers recorded yet.',
    ],
  ])('says so, aloud too, when zkpay %s', async (_case, answer, line) => {
    openWithZkpay(payment.id, evmNetworkOf(payment), answer());
    await screen.findByText('zkpay contract verified');
    await turnOn();

    await waitFor(() => {
      expect(part('api-history').textContent.trim()).toBe(line);
    });
    await hears(line);
    expectLocalParts();
  });
});

describe('watching a payment', () => {
  it('keeps it on this device under a name, until the visitor stops', async () => {
    openRecord(payment.id, evmNetworkOf(payment));
    await screen.findByRole('heading', { name: 'Watch this payment' });

    fireEvent.change(screen.getByLabelText('Label (optional)'), { target: { value: 'Order 1042' } });
    press('Watch');

    expect(await screen.findByRole('heading', { name: 'On your watch list' })).toBeDefined();
    expect(await listWatchEntries()).toMatchObject([{ id: payment.id, label: 'Order 1042', source: 'record' }]);

    fireEvent.change(screen.getByLabelText('Label (optional)'), { target: { value: 'Order 1043' } });
    press('Save label');
    await waitFor(async () => {
      expect(await listWatchEntries()).toMatchObject([{ label: 'Order 1043' }]);
    });

    press('Stop watching');
    await focusMovesTo(() => screen.getByRole('button', { name: 'Watch' }));
    expect(await listWatchEntries()).toEqual([]);
    await hears('Removed from the watch list');
  });
});

describe('exporting a record', () => {
  const exported = async (reader: unknown): Promise<unknown> => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (file: Blob) => `blob:${String(files.push(file))}` }));
    openRecord(payment.id, reader, '#view=export');
    await pressOnceThere('Download the record');
    return JSON.parse((await files[0]?.text()) ?? '');
  };

  it('draws the id as a code, and downloads what a later import needs', async () => {
    const file = await exported(evmNetworkOf(payment));

    expect(screen.getByRole('img', { name: 'QR code of the payment id' })).toBeDefined();
    expect(file).toEqual({
      version: 1,
      id: payment.id,
      ref: payment.ref,
      digest: payment.digest,
      network: 'eip155:8453',
      address: payment.deposit.address,
    });
    expect(screen.getByRole('link', { name: 'Back to the record' }).getAttribute('href')).toBe(`/x/${payment.id}`);
  });

  it('leaves an address out that nobody could check', async () => {
    expect(await exported(createEip155FixtureReader())).toMatchObject({ id: payment.id, address: null });
  });

  it('waits for the check to finish before offering the download so the file includes the address', async () => {
    const files: Blob[] = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (file: Blob) => `blob:${String(files.push(file))}` }));
    const { reader, answer } = slowNetwork(evmNetworkOf(payment));
    openRecord(payment.id, reader, '#view=export');

    expect(screen.queryByRole('button', { name: 'Download the record' })).toBeNull();
    answer();

    await pressOnceThere('Download the record');
    expect(JSON.parse((await files[0]?.text()) ?? '')).toMatchObject({
      id: payment.id,
      address: payment.deposit.address,
    });
  });
});
