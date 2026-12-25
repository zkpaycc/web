// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExplorerHomeScreen } from './ExplorerScreen.tsx';

const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const NEAR_ADDRESS = 'ab'.repeat(32);
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const API = 'https://api.example.test';
const LOOKING = 'Looking for this transaction on public networks...';

const fetchFn = vi.fn<typeof fetch>();
const onNavigate = vi.fn<(href: string) => void>();

const unknownEverywhere = (): Promise<Response> =>
  Promise.resolve(Response.json({ result: null, data: { transaction: null } }));
const silent = (): Promise<Response> => Promise.resolve(new Response(null, { status: 429 }));
const silentOnTestnets: typeof fetch = (url) => ((url as string).includes('testnet') ? silent() : unknownEverywhere());
const knownOnEvm: typeof fetch = (_url, init) => {
  const { method } = JSON.parse((init?.body ?? '{}') as string) as { method?: string };
  const transfer = { to: '0x9f3a6c1e5b7d2048aa61c3f09e4d7b12aa61c3f0', value: '0x1', status: '0x1', blockNumber: '0x10', logs: [] };
  return Promise.resolve(Response.json({ result: method === 'eth_getBlockByNumber' ? { number: '0x10' } : transfer }));
};

function open({ isMirrorFragment = false } = {}): void {
  render(
    <UiProvider strings={createUiStrings('en')}>
      <ExplorerHomeScreen
        isMirrorFragment={isMirrorFragment}
        merchantMode={false}
        apiBaseUrl={API}
        fetchFn={fetchFn}
        onNavigate={onNavigate}
      />
    </UiProvider>,
  );
}

function type(text: string): void {
  fireEvent.change(screen.getByRole('textbox', { name: /^Payment id/ }), { target: { value: text } });
}

function inspect(text: string): void {
  type(text);
  fireEvent.click(screen.getByRole('button', { name: 'Inspect' }));
}

function announced(): string | null {
  return screen.getByRole('status').textContent;
}

const BESIDE_THE_ANNOUNCEMENT = { ignore: '[role="status"]' };

function addressLink(): string | null {
  return screen.getByRole('link', { name: 'Open it as an address' }).getAttribute('href');
}

describe('ExplorerHomeScreen, for a text that can be a transaction hash or an address', () => {
  beforeEach(() => {
    fetchFn.mockReset().mockImplementation(unknownEverywhere);
    onNavigate.mockReset();
  });
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('shows an EVM transaction when a network knows it', async () => {
    open();
    fetchFn.mockImplementation(knownOnEvm);

    inspect(HASH_OR_SUI_ADDRESS);

    expect(await screen.findByText(/^Confirmed on /, BESIDE_THE_ANNOUNCEMENT)).toBeDefined();
    expect(screen.getByRole('link', { name: /^View transaction on block explorer/ })).toBeDefined();
    expect(screen.queryByText(LOOKING, BESIDE_THE_ANNOUNCEMENT)).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('tells a screen reader that it looks, and then what it found', async () => {
    const nodes = Promise.withResolvers<undefined>();
    open();
    fetchFn.mockImplementation((...asked) => nodes.promise.then(() => knownOnEvm(...asked)));

    inspect(HASH_OR_SUI_ADDRESS);
    await waitFor(() => {
      expect(announced()).toBe(LOOKING);
    });
    nodes.resolve(undefined);

    await waitFor(() => {
      expect(announced()).toMatch(/^Confirmed on .+\. Open it in the block explorer to see what it did\.$/);
    });
  });

  it('shows a Sui transaction when a network knows it', async () => {
    open();
    const transaction = { effects: { status: 'SUCCESS', checkpoint: { sequenceNumber: 1 }, balanceChangesJson: [] } };
    fetchFn.mockImplementation(() => Promise.resolve(Response.json({ data: { transaction } })));

    inspect(DIGEST_OR_SOLANA_ADDRESS);

    expect(await screen.findByText(/^Confirmed on Sui/, BESIDE_THE_ANNOUNCEMENT)).toBeDefined();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each([
    ['no network knows such a transaction', unknownEverywhere],
    ['one network does not answer and no other knows such a transaction', silentOnTestnets],
  ])('opens the Solana address when %s', async (_case, nodes) => {
    open();
    fetchFn.mockImplementation(nodes);

    inspect(DIGEST_OR_SOLANA_ADDRESS);

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);
    });
  });

  it('leaves the choice to the reader when no network knows a hash that is more likely an EVM one', async () => {
    open();
    inspect(HASH_OR_SUI_ADDRESS);

    expect(await screen.findByText('Transaction not found')).toBeDefined();
    expect(addressLink()).toBe(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}`);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('opens a NEAR address at once, because no network we ask has such transactions', () => {
    open();
    inspect(NEAR_ADDRESS);

    expect(onNavigate).toHaveBeenCalledWith(`/x/addr/near/${NEAR_ADDRESS}`);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each([
    [false, `/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
    [true, `#/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
  ])('has a link to the address while it looks (on a mirror: %s)', (isMirrorFragment, href) => {
    open({ isMirrorFragment });
    fetchFn.mockImplementation(() => new Promise<Response>(() => undefined));

    inspect(HASH_OR_SUI_ADDRESS);

    expect(screen.getByText(LOOKING, BESIDE_THE_ANNOUNCEMENT)).toBeDefined();
    expect(addressLink()).toBe(href);
  });

  it('does not guess that it is an address when no network answers', async () => {
    open();
    fetchFn.mockImplementation(silent);

    inspect(DIGEST_OR_SOLANA_ADDRESS);

    expect(await screen.findByText("Can't reach the networks right now")).toBeDefined();
    expect(addressLink()).toBe(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('tells a screen reader too when a text is no payment, address or transaction', async () => {
    open();
    inspect('zkpay1damaged');

    expect(screen.getByText(/^This id is damaged/, BESIDE_THE_ANNOUNCEMENT)).toBeDefined();
    await waitFor(() => {
      expect(announced()).toMatch(/^This id is damaged/);
    });
  });

  it('tells a screen reader how an import went', async () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: /^Import Watch List/ }));
    fireEvent.change(screen.getByRole('textbox', { name: /^Paste JSON/ }), { target: { value: 'not a record' } });
    fireEvent.click(screen.getByRole('button', { name: 'Import JSON' }));

    await waitFor(() => {
      expect(announced()).toBe('Imported 0 record(s), skipped 0 duplicate(s), 1 error(s).');
    });
  });

  it.each([
    ['something else is looked up', () => { inspect('AB12C DE34F'); }],
    ['the text is changed', () => { type('zkpay1'); }],
    ['the page is left', cleanup],
  ])('drops a late answer when %s in the meantime', async (_case, meanwhile) => {
    open();
    const nodes = Promise.withResolvers<undefined>();
    fetchFn.mockImplementation(() => nodes.promise.then(unknownEverywhere));
    inspect(DIGEST_OR_SOLANA_ADDRESS);
    meanwhile();

    nodes.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByText(LOOKING, BESIDE_THE_ANNOUNCEMENT)).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('asks zkpay about the transaction only with faster history turned on', async () => {
    open();
    fetchFn.mockImplementation(knownOnEvm);
    const askedZkpay = (): boolean => fetchFn.mock.calls.some(([url]) => (url as string).startsWith(API));

    inspect(HASH_OR_SUI_ADDRESS);
    await screen.findByText(/^Confirmed on /, BESIDE_THE_ANNOUNCEMENT);
    expect(askedZkpay()).toBe(false);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Use zkpay for faster history' }));
    inspect(HASH_OR_SUI_ADDRESS);
    await screen.findByText(/^Confirmed on /, BESIDE_THE_ANNOUNCEMENT);
    expect(askedZkpay()).toBe(true);
  });
});
