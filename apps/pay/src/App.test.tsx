// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { MintedId } from '@zkpay/sdk/mint';
import { numberToHex } from 'viem';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  SILENT_READER,
  createEip155FixtureReader,
  suiGraphqlData,
  suiNode,
  suiPublish,
  withLastByteChanged,
} from '../test/chain-fixtures.ts';
import { payControls, press, pressOnceThere } from '../test/page.ts';
import { MERCHANT, SUI, mint } from '../test/payments.ts';
import { openPage } from '../test/render.tsx';

const API = 'https://api.example.test';

const link = (name: string) => screen.getByRole('link', { name });
const goTo = (href: string): void => {
  act(() => {
    window.history.replaceState(null, '', href);
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
};

afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('the header', () => {
  it('leads a payer nowhere, so that nobody leaves the checkout by accident', async () => {
    const { id } = await mint();
    openPage(`/p/${id}`);

    expect(screen.getByRole('img', { name: 'zkpay' })).toBeDefined();
    expect(within(screen.getByRole('banner')).queryByRole('link')).toBeNull();
  });

  it('leads nowhere either while the shop still prepares the payment', () => {
    openPage('/p/opening');

    expect(screen.getByRole('heading', { level: 1, name: 'Opening the checkout' })).toBeDefined();
    expect(document.title).toBe('Opening the checkout - zkpay');
    expect(within(screen.getByRole('banner')).queryByRole('link')).toBeNull();
  });

  it('leads to the explorer and to the create tool from every other page, and says which one is open', async () => {
    openPage('/new');
    await screen.findByRole('heading', { name: 'Create a payment link' });
    expect(link('Create link').getAttribute('aria-current')).toBe('page');

    fireEvent.click(link('zkpay'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Look up a payment' })).toBeDefined();
    expect(window.location.pathname).toBe('/x');
    expect(link('Explorer').getAttribute('aria-current')).toBe('page');
    expect(link('Create link').getAttribute('aria-current')).toBeNull();
  });

  it('moves the focus to the new page, whose title a screen reader then reads', async () => {
    openPage('/x');
    fireEvent.click(link('Create link'));

    await screen.findByRole('heading', { name: 'Create a payment link' });
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(document.title).toBe('Create a payment link - zkpay');
  });

  it('starts a new form when "Create link" is pressed on the page of the last one', async () => {
    openPage('/new');
    const address = await screen.findByLabelText('Your address');
    fireEvent.change(address, { target: { value: MERCHANT } });

    fireEvent.click(link('Create link'));

    expect(screen.getByLabelText<HTMLInputElement>('Your address').value).toBe('');
  });

  it('keeps every link in the fragment on a page that was opened that way', async () => {
    openPage('/#/x');
    await screen.findByRole('heading', { level: 1, name: 'Look up a payment' });

    expect(link('Create link').getAttribute('href')).toBe('#/new');
  });
});

describe('the language', () => {
  it('changes the whole page, and is remembered for the next visit', async () => {
    openPage('/new');
    await screen.findByRole('heading', { name: 'Create a payment link' });

    await pressOnceThere('Display settings');
    fireEvent.click(screen.getByRole('radio', { name: 'العربية' }));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe('rtl');
    });
    expect(document.documentElement.lang).toBe('ar');
    expect(localStorage.getItem('zkpay.locale')).toBe('ar');
    expect(document.querySelector('h1')?.textContent).toBe('إنشاء رابط دفع');
  });
});

it('puts the usual address in the place of the one in a printed QR code', async () => {
  const { id } = await mint();
  openPage(`/P/${id.toUpperCase()}`);

  expect(window.location.pathname).toBe(`/p/${id}`);
});

describe('another source for a network', () => {
  const CHOSEN = 'https://chosen.example.test';
  const SAVED = 'zkpay.sources';
  const BASE_SEPOLIA_CHAIN = 84_532;
  let onBaseSepolia: MintedId;
  beforeAll(async () => {
    onBaseSepolia = await mint({ network: 'eip155:84532' });
  });

  const chooseSource = async (url: string): Promise<void> => {
    await pressOnceThere('Change network source');
    fireEvent.click(await screen.findByRole('radio', { name: 'Another source' }));
    fireEvent.change(screen.getByLabelText('URL of the source'), { target: { value: url } });
    press('Use this source');
  };

  it('is asked only about the network that it was chosen for, and remembered for the next visit', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => {
      asked.push(url);
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id: 1, result: numberToHex(BASE_SEPOLIA_CHAIN) }));
    });
    openPage(`/p/${onBaseSepolia.id}`);
    await chooseSource(CHOSEN);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(asked).toContain(CHOSEN);
    expect(localStorage.getItem(SAVED)).toBe(JSON.stringify({ 'eip155:84532': [CHOSEN] }));

    asked.length = 0;
    goTo('/new');
    fireEvent.change(await screen.findByLabelText('Network'), { target: { value: 'eip155:11155111' } });
    fireEvent.change(screen.getByLabelText('Your address'), { target: { value: MERCHANT } });
    press('Create payment link');
    await waitFor(() => {
      expect(asked).not.toEqual([]);
    });

    expect(asked).not.toContain(CHOSEN);
  });

  it('is still compared with the one before it', async () => {
    const { id } = await mint({ network: SUI });
    const another = { publish: withLastByteChanged(suiPublish()) };
    let isUsualSourceDown = true;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const isChosen = url === CHOSEN;
      if (!isChosen && isUsualSourceDown) return Promise.reject(new TypeError('Failed to fetch'));
      return Promise.resolve(Response.json({ data: suiGraphqlData(init.body as string, isChosen ? {} : another) }));
    });
    openPage(`/p/${id}`);
    await screen.findByText("Can't reach the Sui network right now.");
    isUsualSourceDown = false;

    await chooseSource(CHOSEN);

    expect(await screen.findByRole('heading', { level: 1, name: "Don't pay" })).toBeDefined();
    expect(payControls()).toHaveLength(0);
  });

  it('takes the place of one that showed another contract', async () => {
    const { id } = await mint({ network: SUI });
    const another = { publish: withLastByteChanged(suiPublish()) };
    const nodes = suiNode((url) => (url === CHOSEN ? {} : another));
    let answerAboutContract: () => void = () => undefined;
    const isAnswering = new Promise<void>((resolve) => {
      answerAboutContract = resolve;
    });
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      if (url === CHOSEN && (init.body as string).includes('asMoveObject')) await isAnswering;
      return nodes(url, init);
    });
    openPage(`/p/${id}`);
    await screen.findByRole('heading', { level: 1, name: "Don't pay" });

    await chooseSource(CHOSEN);

    expect(await screen.findAllByText('Checking the payment address')).not.toHaveLength(0);
    expect(screen.queryByRole('heading', { level: 1, name: "Don't pay" })).toBeNull();
    answerAboutContract();
    expect(await screen.findByText('Waiting for your payment')).toBeDefined();
    expect(payControls()).not.toHaveLength(0);
  });

  it.each([
    ['serves another network', () => Promise.resolve(Response.json({ result: '0x89' })), 'This source is for another network, not Base Sepolia.'],
    [
      'gives no answer',
      () => Promise.reject(new TypeError('Failed to fetch')),
      "This source doesn't answer. Check the address, or try another one.",
    ],
  ])('is refused and not remembered when it %s', async (_problem, answer, reason) => {
    vi.stubGlobal('fetch', answer);
    openPage(`/p/${onBaseSepolia.id}`, { options: { openReader: () => SILENT_READER } });

    await chooseSource(CHOSEN);

    expect(await screen.findByText(reason)).toBeDefined();
    expect(localStorage.length).toBe(0);
  });

  it('is not taken any more when the payer has closed the window before it answers', async () => {
    let answer: (response: Response) => void = () => undefined;
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => (answer = resolve)));
    openPage(`/p/${onBaseSepolia.id}`, { options: { openReader: () => SILENT_READER } });
    await chooseSource(CHOSEN);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await act(async () => {
      answer(Response.json({ result: numberToHex(BASE_SEPOLIA_CHAIN) }));
      await Promise.resolve();
    });

    expect(localStorage.length).toBe(0);
  });

  it('is refused when the page could not read it', async () => {
    openPage(`/p/${onBaseSepolia.id}`, { options: { openReader: () => SILENT_READER } });

    await chooseSource('https://user:pass@rpc.example.test');

    expect(await screen.findByText('Enter an http:// or https:// address without a username or password.')).toBeDefined();
    expect(localStorage.length).toBe(0);
  });
});

it('offers to register a new link where it can ask zkpay', async () => {
  openPage('/new', { apiBaseUrl: API, options: { openReader: () => createEip155FixtureReader() } });
  fireEvent.change(await screen.findByLabelText('Your address'), { target: { value: MERCHANT } });
  press('Create payment link');

  expect(await screen.findByRole('button', { name: 'Register this link' })).toBeDefined();
});
