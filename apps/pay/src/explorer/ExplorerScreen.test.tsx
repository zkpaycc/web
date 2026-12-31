// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusMovesTo, hears, press } from '../../test/page.ts';
import { SOLANA, mint } from '../../test/payments.ts';
import { openPage } from '../../test/render.tsx';
import { listWatchEntries, removeWatchEntry, watchPayment } from './watch/watch-store.ts';

const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const NEAR_ADDRESS = 'ab'.repeat(32);
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const API = 'https://api.example.test';
const LOOKING = 'Looking for this transaction on public networks...';

type Nodes = typeof fetch;
const unknownEverywhere: Nodes = () => Promise.resolve(Response.json({ result: null, data: { transaction: null } }));
const silent: Nodes = () => Promise.resolve(new Response(null, { status: 429 }));
const silentOnTestnets: Nodes = (url) => ((url as string).includes('testnet') ? silent(url) : unknownEverywhere(url));
const neverAnswer: Nodes = () => new Promise(() => undefined);
const knownOnEvm: Nodes = (_url, init) => {
  const { method } = JSON.parse((init?.body ?? '{}') as string) as { method?: string };
  const transfer = { to: '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0', value: '0x1', status: '0x1', blockNumber: '0x10', logs: [] };
  return Promise.resolve(Response.json({ result: method === 'eth_getBlockByNumber' ? { number: '0x10' } : transfer }));
};
const knownOnSui: Nodes = () => {
  const transaction = {
    effects: {
      status: 'SUCCESS',
      checkpoint: { sequenceNumber: 1 },
      balanceChangesJson: [],
      objectChanges: { pageInfo: { hasNextPage: false, endCursor: null }, nodes: [] },
    },
  };
  return Promise.resolve(Response.json({ data: { transaction } }));
};

async function openExplorer(nodes: Nodes = unknownEverywhere, href = '/x') {
  const fetchFn = vi.fn(nodes);
  const page = openPage(href, { apiBaseUrl: API, options: { fetchFn } });
  await screen.findByRole('heading', { name: 'Look up a payment' });
  return { ...page, fetchFn };
}

const type = (text: string): void => {
  fireEvent.change(screen.getByLabelText('Payment link, id, transaction hash or address'), { target: { value: text } });
};
const lookUp = (text: string): void => {
  type(text);
  press('Look up');
};
const report = () => screen.findByTestId('tx-lookup-result');
const addressLink = () => screen.getByRole('link', { name: 'Open it as an address' }).getAttribute('href');

afterEach(async () => {
  localStorage.clear();
  vi.unstubAllGlobals();
  for (const { key } of await listWatchEntries()) await removeWatchEntry(key);
});

describe('looking up a text that can be a transaction hash or an address', () => {
  it.each([
    ['an EVM', knownOnEvm, HASH_OR_SUI_ADDRESS, /^Confirmed on /],
    ['a Sui', knownOnSui, DIGEST_OR_SOLANA_ADDRESS, /^Confirmed on Sui/],
  ])('shows %s transaction when a network knows it', async (_family, nodes, text, headline) => {
    await openExplorer(nodes);
    lookUp(text);

    expect((await report()).textContent).toMatch(headline);
    expect(screen.getByRole('link', { name: /^Open in the block explorer/ })).toBeDefined();
    expect(screen.queryByRole('link', { name: 'Open it as an address' })).toBeNull();
    expect(window.location.pathname).toBe('/x');
  });

  it('tells a screen reader that it looks, and then what it found', async () => {
    const answered = Promise.withResolvers<undefined>();
    await openExplorer((...asked) => answered.promise.then(() => knownOnEvm(...asked)));

    lookUp(HASH_OR_SUI_ADDRESS);
    await hears(LOOKING);

    answered.resolve(undefined);
    await hears(/^Confirmed on .+\. Open it in the block explorer to see what it did\.$/);
  });

  it('opens the Solana address when no network knows such a transaction', async () => {
    await openExplorer();
    lookUp(DIGEST_OR_SOLANA_ADDRESS);

    expect(await screen.findByRole('heading', { level: 1, name: 'Address' })).toBeDefined();
    expect(window.location.pathname).toBe(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);
    await focusMovesTo(() => screen.getByRole('main'));
  });

  it('leaves the choice to the visitor when no network knows a hash that is more likely an EVM one', async () => {
    await openExplorer();
    lookUp(HASH_OR_SUI_ADDRESS);

    expect((await report()).textContent).toMatch(/^Transaction not found/);
    expect(addressLink()).toBe(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}`);
    expect(window.location.pathname).toBe('/x');
  });

  it.each([
    ['no network answers', silent, /^Can't reach the networks right now/],
    ['one network does not answer', silentOnTestnets, /^Transaction not found/],
  ])('does not guess that it is an address when %s', async (_case, nodes, headline) => {
    await openExplorer(nodes);
    lookUp(DIGEST_OR_SOLANA_ADDRESS);

    expect((await report()).textContent).toMatch(headline);
    expect(addressLink()).toBe(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);
    expect(window.location.pathname).toBe('/x');
  });

  it.each([
    ['/x', `/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
    ['/#/x', `#/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
  ])('has a link to the address while it looks, on %s', async (page, href) => {
    await openExplorer(neverAnswer, page);
    lookUp(HASH_OR_SUI_ADDRESS);

    expect(addressLink()).toBe(href);
  });

  it('opens a NEAR address at once, because no network that the page asks has such transactions', async () => {
    const { fetchFn } = await openExplorer();
    lookUp(NEAR_ADDRESS);

    expect(window.location.pathname).toBe(`/x/addr/near/${NEAR_ADDRESS}`);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each([
    ['something else is looked up', () => { lookUp('AB12C DE34F'); }],
    ['the text is changed', () => { type('zkpay1'); }],
    ['the page is left', () => { fireEvent.click(screen.getByRole('link', { name: 'Create link' })); }],
  ])('drops a late answer when %s in the meantime', async (_case, meanwhile) => {
    const answered = Promise.withResolvers<undefined>();
    await openExplorer((...asked) => answered.promise.then(() => unknownEverywhere(...asked)));
    lookUp(DIGEST_OR_SOLANA_ADDRESS);
    meanwhile();
    const { pathname } = window.location;

    answered.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByTestId('tx-lookup-result')).toBeNull();
    expect(window.location.pathname).toBe(pathname);
  });
});

describe('looking up anything else', () => {
  it('opens the record of a payment link', async () => {
    const { id } = await mint();
    await openExplorer();
    lookUp(`https://pay.zkpay.cc/p/${id}`);

    expect(await screen.findByRole('heading', { name: 'Payment record 25.00 USDC' })).toBeDefined();
    expect(window.location.pathname).toBe(`/x/${id}`);
  });

  it('says at the field, and aloud, why a text leads nowhere', async () => {
    await openExplorer();
    lookUp('zkpay1damaged');

    const field = screen.getByLabelText('Payment link, id, transaction hash or address');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toMatch(/^This payment id is damaged/);

    type('zkpay1damage');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('names the address that a payment request of a wallet asks to pay', async () => {
    await openExplorer();
    lookUp('ethereum:0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0@8453?value=1');

    const alert = screen.getByRole('alert');
    expect(alert.textContent).toMatch(/^This is a wallet's payment request/);
    expect(within(alert).getByText('0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0')).toBeDefined();
  });

  it('looks up a pasted text at once', async () => {
    vi.stubGlobal('navigator', { clipboard: { readText: () => Promise.resolve(` ${NEAR_ADDRESS}\n`) } });
    await openExplorer();
    press('Paste');

    expect(await screen.findByRole('heading', { level: 1, name: 'Address' })).toBeDefined();
  });

  it('does nothing without a text', async () => {
    const { fetchFn } = await openExplorer();
    lookUp('  ');

    expect(screen.queryByRole('alert')).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('the faster history of zkpay', () => {
  const choice = () => screen.getByRole('checkbox', { name: 'Use zkpay for faster history' });

  it('is off until the visitor turns it on, and then says who sees the addresses', async () => {
    const { fetchFn } = await openExplorer(knownOnEvm);
    const asksZkpay = (): boolean => fetchFn.mock.calls.some(([url]) => (url as string).startsWith(API));

    lookUp(HASH_OR_SUI_ADDRESS);
    await report();
    expect(asksZkpay()).toBe(false);
    expect(screen.getByText("Your network source sees which addresses you look up. zkpay doesn't.")).toBeDefined();

    fireEvent.click(choice());
    lookUp(HASH_OR_SUI_ADDRESS);
    await waitFor(() => {
      expect(asksZkpay()).toBe(true);
    });
    expect(screen.getByText('Your network source and zkpay see which addresses you look up.')).toBeDefined();
  });

  it('stays on for the next visit, until the visitor turns it off', async () => {
    const { unmount } = await openExplorer();
    fireEvent.click(choice());
    unmount();

    const second = await openExplorer();
    expect(choice().getAttribute('aria-checked')).toBe('true');
    fireEvent.click(choice());
    second.unmount();

    await openExplorer();
    expect(choice().getAttribute('aria-checked')).toBe('false');
  });

  it('is not offered on a mirror, which never asks zkpay', async () => {
    localStorage.setItem('zkpay.explorer.history', 'on');
    openPage('/#/x', { apiBaseUrl: null });

    expect(await screen.findByText("Your network source sees which addresses you look up. zkpay doesn't.")).toBeDefined();
    expect(screen.queryByRole('checkbox', { name: 'Use zkpay for faster history' })).toBeNull();
  });
});

describe('the page of an address', () => {
  it('has the address to copy, and the block explorers of its networks', async () => {
    openPage(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);

    expect(await screen.findByText(DIGEST_OR_SOLANA_ADDRESS)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Copy address' })).toBeDefined();
    expect(screen.getByRole('link', { name: /^Solana ?\(/ }).getAttribute('href')).toBe(
      `https://solscan.io/account/${DIGEST_OR_SOLANA_ADDRESS}`,
    );
    expect(screen.getByRole('link', { name: 'Back to the explorer' }).getAttribute('href')).toBe('/x');
  });

  it('has no block explorers for a network that the registry does not list', async () => {
    openPage('/x/addr/near/merchant.near');

    expect(await screen.findByText('merchant.near')).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'See it in a block explorer' })).toBeNull();
  });

  it('shows an error for a text that is no address', async () => {
    openPage('/x/addr/eip155/not-a-real-address');

    expect(await screen.findByRole('alert')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Copy address' })).toBeNull();
  });
});

describe('the watch list', () => {
  const rows = () => within(screen.getByRole('list', { name: 'Watch list' })).getAllByRole('listitem');
  const importText = (text: string): void => {
    fireEvent.click(screen.getByText('Import a list or a recovery kit'));
    fireEvent.change(screen.getByLabelText('Or paste its contents'), { target: { value: text } });
    press('Import');
  };

  it('says what it is for while it is empty', async () => {
    await openExplorer();

    expect(await screen.findByText('Nothing on your watch list yet')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Download as JSON' })).toBeNull();
  });

  it('leads to the record of each payment, with what it asks for', async () => {
    const [fixed, open] = await Promise.all([mint(), mint({ network: SOLANA, asset: 'SOL', amount: null })]);
    await watchPayment(fixed.id, { label: 'Order 1042', source: 'record' });
    await openExplorer();

    const [first] = await screen.findAllByRole('listitem');
    expect(first?.textContent).toContain('Order 1042');
    expect(first?.textContent).toContain('25.00 USDC on Base');
    expect(first?.textContent).toContain(fixed.ref);
    expect(screen.getByRole('link', { name: 'Order 1042' }).getAttribute('href')).toBe(`/x/${fixed.id}`);

    importText(`id\n${open.id}`);
    expect(await screen.findByText('Any amount of SOL on Solana')).toBeDefined();
    expect(screen.getByRole('link', { name: open.ref }).getAttribute('href')).toBe(`/x/${open.id}`);
  });

  it('offers to forward a payment only in merchant mode', async () => {
    const { id } = await mint();
    await watchPayment(id, { label: 'Order 1042', source: 'record' });
    await openExplorer();
    await screen.findByRole('link', { name: 'Order 1042' });
    expect(screen.queryByRole('link', { name: 'Forward' })).toBeNull();

    fireEvent.click(screen.getByRole('link', { name: 'Open merchant mode' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Merchant mode' })).toBeDefined();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    const forward = await screen.findByRole('link', { name: 'Forward' });
    expect(forward.getAttribute('href')).toBe(`/x/${id}#area=forward`);
    expect(document.getElementById(forward.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Order 1042');
  });

  it('hands the focus on when a payment is removed', async () => {
    for (const label of ['Third', 'Second', 'First']) {
      await watchPayment((await mint()).id, { label, source: 'record' });
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    await openExplorer();
    await screen.findByRole('link', { name: 'First' });
    const remove = async (label: string): Promise<void> => {
      const row = rows().find(({ textContent }) => textContent.includes(label));
      fireEvent.click(within(row as HTMLElement).getByRole('button', { name: 'Remove from the watch list' }));
      await waitFor(() => {
        expect(screen.queryByRole('link', { name: label })).toBeNull();
      });
    };

    await remove('First');
    expect(document.activeElement?.textContent).toBe('Second');
    await hears('Removed from the watch list');

    await remove('Third');
    expect(document.activeElement?.textContent).toBe('Second');

    await remove('Second');
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Watch list' }));
    expect(await screen.findByText('Nothing on your watch list yet')).toBeDefined();
  });

  it('says aloud how an import went, and keeps a text with refused lines to correct it', async () => {
    const { id } = await mint();
    await openExplorer();

    const pasted = () => screen.getByLabelText<HTMLTextAreaElement>('Or paste its contents');

    importText(`id\n${id}\nnot a payment`);
    await hears('Added: 1. Already in the list: 0. Refused: 1. Lines without a payment id: 3.');
    expect(pasted().value).toBe(`id\n${id}\nnot a payment`);

    fireEvent.change(pasted(), { target: { value: `id\n${id}` } });
    press('Import');
    await hears('Added: 0. Already in the list: 1. Refused: 0.');
    expect(pasted().value).toBe('');
  });

  it('says why a file cannot be read', async () => {
    await openExplorer();
    importText('{"version":99,"entries":[]}');

    expect((await screen.findByRole('alert')).textContent).toMatch(/^This file was made by a newer version of this page/);
  });

  it('refuses a file that is too large before it reads it', async () => {
    const { container } = await openExplorer();
    const file = new File(['x'.repeat(5 * 1024 * 1024 + 1)], 'ids.jsonl');
    const read = vi.spyOn(file, 'text');

    fireEvent.change(container.querySelector('input[type="file"]') as Element, { target: { files: [file] } });

    expect((await screen.findByRole('alert')).textContent).toBe(
      'This file is larger than 5 MB. Split it and import the parts.',
    );
    expect(read).not.toHaveBeenCalled();
  });

  it('says so when the browser refuses to keep a list', async () => {
    const refusal = new DOMException('The operation is insecure.', 'SecurityError');
    vi.stubGlobal('indexedDB', {
      open: () => {
        throw refusal;
      },
    });
    await openExplorer();

    expect(await screen.findByText(/^This browser doesn't let the page save a watch list/)).toBeDefined();
  });
});
