// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createUiStrings } from '@zkpay/i18n';
import { UiProvider } from '@zkpay/ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExplorerHomeScreen } from './ExplorerScreen.tsx';

const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const API = 'https://api.example.test';
const LOOKING = /^Looking for this transaction/;

const fetchFn = vi.fn<typeof fetch>();
const onNavigate = vi.fn<(href: string) => void>();

const unknownEverywhere = (): Promise<Response> =>
  Promise.resolve(Response.json({ result: null, data: { transaction: null } }));
const silent = (): Promise<Response> => Promise.resolve(new Response(null, { status: 429 }));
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

    expect(await screen.findByText(/^Confirmed on /)).toBeDefined();
    expect(screen.getByText(/^Confirmed transaction found on /)).toBeDefined();
    expect(screen.queryByText(LOOKING)).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('shows a Sui transaction when a network knows it', async () => {
    open();
    const transaction = { effects: { status: 'SUCCESS', checkpoint: { sequenceNumber: 1 }, balanceChanges: { nodes: [], pageInfo: { hasNextPage: false } } } };
    fetchFn.mockImplementation(() => Promise.resolve(Response.json({ data: { transaction } })));

    inspect(DIGEST_OR_SOLANA_ADDRESS);

    expect(await screen.findByText(/^Confirmed on Sui/)).toBeDefined();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each([
    ['sui', HASH_OR_SUI_ADDRESS],
    ['solana', DIGEST_OR_SOLANA_ADDRESS],
  ])('opens the %s address when no network knows such a transaction', async (family, address) => {
    open();
    inspect(address);

    await waitFor(() => {
      expect(onNavigate).toHaveBeenCalledWith(`/x/addr/${family}/${address}`);
    });
  });

  it.each([
    [false, `/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
    [true, `#/x/addr/sui/${HASH_OR_SUI_ADDRESS}`],
  ])('has a link to the address while it looks (on a mirror: %s)', (isMirrorFragment, href) => {
    open({ isMirrorFragment });
    fetchFn.mockImplementation(() => new Promise<Response>(() => undefined));

    inspect(HASH_OR_SUI_ADDRESS);

    expect(screen.getByText(LOOKING)).toBeDefined();
    expect(addressLink()).toBe(href);
  });

  it('does not guess that it is an address when the networks do not answer', async () => {
    open();
    fetchFn.mockImplementation(silent);

    inspect(HASH_OR_SUI_ADDRESS);

    expect(await screen.findByText("Can't reach network RPCs right now")).toBeDefined();
    expect(addressLink()).toBe(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}`);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('says how a hash looks when its 0x is missing', async () => {
    open();
    inspect(HASH_OR_SUI_ADDRESS.slice(2));

    expect(await screen.findByText('Not a recognised transaction hash')).toBeDefined();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it.each([
    ['something else is looked up', () => { inspect('AB12C DE34F'); }],
    ['the text is changed', () => { type('zkpay1'); }],
    ['the page is left', cleanup],
  ])('drops a late answer when %s in the meantime', async (_case, meanwhile) => {
    open();
    const nodes = Promise.withResolvers<undefined>();
    fetchFn.mockImplementation(() => nodes.promise.then(unknownEverywhere));
    inspect(HASH_OR_SUI_ADDRESS);
    meanwhile();

    nodes.resolve(undefined);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByText(LOOKING)).toBeNull();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('asks zkpay about the transaction only with faster history turned on', async () => {
    open();
    fetchFn.mockImplementation(knownOnEvm);
    const askedZkpay = (): boolean => fetchFn.mock.calls.some(([url]) => (url as string).startsWith(API));

    inspect(HASH_OR_SUI_ADDRESS);
    await screen.findByText(/^Confirmed on /);
    expect(askedZkpay()).toBe(false);

    fireEvent.click(screen.getByRole('checkbox', { name: 'Use zkpay for faster history' }));
    inspect(HASH_OR_SUI_ADDRESS);
    await screen.findByText(/^Confirmed on /);
    expect(askedZkpay()).toBe(true);
  });
});
