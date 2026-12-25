// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { decodeId, type DecodedId, type Eip155Reader } from '@zkpay/core';
import { bytesToHex } from 'viem';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEip155FixtureReader, createSolanaFixtureReader } from '../../test/chain-fixtures.ts';
import { focusMovesTo } from '../../test/page.ts';
import { everythingOpen, testnetsOnly } from '../../test/registries.ts';
import { renderScreen } from '../../test/render.tsx';
import type { PayEnvironment } from '../environment.ts';
import { formatPayHref } from '../router.ts';
import CreateScreen from './CreateScreen.tsx';

const MERCHANT = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const UNLISTED = '0x9999999999999999999999999999999999999999';
const BASE_SEPOLIA_USDC = '0x036cbd53842c5426634e7929541ec2318f3dcf7e';
const BASE_SEPOLIA = 'eip155:84532';
const SOLANA_DEVNET = 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1';

const fetchFn = vi.fn<typeof fetch>();

const reading = (changes: Partial<Eip155Reader> = {}): Partial<PayEnvironment> => ({
  options: { openReader: () => ({ ...createEip155FixtureReader(), ...changes }) },
});

function openForm(environment: Partial<PayEnvironment> = {}, registry = testnetsOnly()): void {
  renderScreen(<CreateScreen registry={registry} />, {
    apiBaseUrl: 'https://api.example.test',
    fetchFn,
    ...reading(),
    ...environment,
  });
}

const field = (name: string | RegExp) => screen.getByLabelText<HTMLInputElement>(name);
const addressField = () => field('Your address');
const amountField = () => field(/^Amount/);

function choose(label: 'Network' | 'Coin', value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function type(input: HTMLInputElement, value: string): void {
  fireEvent.change(input, { target: { value } });
}

function submit(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Create payment link' }));
}

async function createLink(): Promise<void> {
  type(addressField(), MERCHANT);
  submit();
  await screen.findByRole('heading', { name: 'Your payment link is ready' });
}

function createdPayment(): DecodedId {
  const href = screen.getByRole('link', { name: /^Open the checkout/ }).getAttribute('href');
  return decodeId(href?.split('/p/')[1] ?? '');
}

function chooseAnotherToken(address: string): void {
  choose('Coin', 'other');
  type(field('Token address'), address);
}

function bill(): string[] {
  return screen.getAllByRole('definition').map(({ textContent }) => textContent);
}

function descriptionOf(input: HTMLInputElement): string {
  const ids = input.getAttribute('aria-describedby')?.split(' ') ?? [];
  return ids.map((id) => document.getElementById(id)?.textContent).join(' ');
}

beforeEach(() => {
  fetchFn.mockReset().mockImplementation(() => Promise.resolve(Response.json({}, { status: 201 })));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('the form for a payment link', () => {
  it('starts with 10 USDC on a network that is open, and lists the others as not open', () => {
    openForm();

    const network = screen.getByLabelText<HTMLSelectElement>('Network');
    const closed = within(network).getAllByRole<HTMLOptionElement>('option').filter(({ disabled }) => disabled);
    expect(network.selectedOptions[0]?.text).toBe('Base Sepolia (test network)');
    expect(screen.getByLabelText<HTMLSelectElement>('Coin').selectedOptions[0]?.text).toBe('USDC');
    expect(amountField().value).toBe('10.00');
    expect(closed.map(({ text }) => text)).toEqual([
      'Ethereum (not open yet)',
      'BNB Smart Chain (not open yet)',
      'Base (not open yet)',
      'Solana (not open yet)',
      'Sui (not open yet)',
    ]);
  });

  it('makes a link from nothing but an address', async () => {
    openForm();
    await createLink();

    const { fields, terms } = createdPayment();
    expect(bytesToHex(fields.destination)).toBe(MERCHANT.toLowerCase());
    expect(terms.amount).toBe(10_000_000n);
    expect(screen.getByText('It takes 10.00 USDC on Base Sepolia.')).toBeDefined();
  });

  it('shows what the merchant receives while they type', () => {
    openForm();
    expect(bill()).toEqual(['10.00 USDC', '0.05 USDC', '9.95 USDC']);

    type(amountField(), '1,5');
    expect(bill()).toEqual(['-', '-', '-']);

    type(amountField(), '');
    expect(screen.queryAllByRole('definition')).toEqual([]);
    expect(screen.getByText(/^This link takes any amount, any number of times\./)).toBeDefined();
  });

  it('warns about exchanges only for the native coin of an EVM network', () => {
    openForm();
    const nativeOf = (network: string): string => {
      const asset = testnetsOnly()
        .getSnapshot()
        .assets.find((candidate) => candidate.network === network && candidate.standard === 'native');
      if (asset === undefined) throw new Error(`No native coin on ${network}`);
      return asset.id;
    };
    const lowGas = () => screen.queryByText(/too little gas/);
    expect(lowGas()).toBeNull();

    choose('Coin', nativeOf(BASE_SEPOLIA));
    expect(lowGas()).not.toBeNull();

    choose('Network', SOLANA_DEVNET);
    choose('Coin', nativeOf(SOLANA_DEVNET));
    expect(lowGas()).toBeNull();
  });
});

describe('a mistake in the form', () => {
  it('shows next to its field after the merchant has left it, not while they type', () => {
    openForm();
    type(addressField(), '0x3C44');
    expect(addressField().getAttribute('aria-invalid')).toBeNull();

    fireEvent.blur(addressField());
    expect(addressField().getAttribute('aria-invalid')).toBe('true');
    expect(descriptionOf(addressField())).toContain("This isn't a valid address on Base Sepolia.");

    type(addressField(), MERCHANT);
    expect(addressField().getAttribute('aria-invalid')).toBeNull();
  });

  it('is no mistake to walk past an empty field', () => {
    openForm();
    fireEvent.blur(addressField());

    expect(addressField().getAttribute('aria-invalid')).toBeNull();
  });

  it('stops the button, which leads to the first one', () => {
    openForm();
    type(amountField(), '0');
    submit();

    expect(document.activeElement).toBe(amountField());
    expect(descriptionOf(amountField())).toContain('Enter an amount greater than zero.');
    expect(descriptionOf(addressField())).toContain('Enter your address.');

    type(amountField(), '5');
    submit();
    expect(document.activeElement).toBe(addressField());
  });

  it('asks for the token too when it is not in the list', () => {
    openForm();
    type(addressField(), MERCHANT);
    choose('Coin', 'other');
    type(field('Decimals'), '99');
    submit();

    expect(document.activeElement).toBe(field('Token address'));
    expect(descriptionOf(field('Token address'))).toContain('Enter a valid token address on this network.');
    expect(descriptionOf(field('Decimals'))).toContain('Enter the decimals of the token, from 0 to 18.');
  });
});

describe('the check of the address', () => {
  it('refuses an address that cannot receive the money, until the merchant enters another one', async () => {
    openForm(reading({ call: () => Promise.resolve(Uint8Array.of(0)) }));
    type(addressField(), MERCHANT);
    submit();

    await waitFor(() => {
      expect(descriptionOf(addressField())).toContain('This contract refuses the coin of the network');
    });
    expect(document.activeElement).toBe(addressField());

    type(addressField(), UNLISTED);
    expect(addressField().getAttribute('aria-invalid')).toBeNull();
  });

  it('makes no link when the network gives no answer, and offers another try and another source', async () => {
    const changeSource = vi.fn();
    const call = vi.fn<Eip155Reader['call']>().mockRejectedValueOnce(new Error('timeout')).mockResolvedValue(Uint8Array.of(1));
    openForm({ ...reading({ call }), changeSource });
    type(addressField(), MERCHANT);
    submit();

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain("Can't reach the Base Sepolia network right now.");
    expect(alert.textContent).toContain('No link was created.');
    fireEvent.click(within(alert).getByRole('button', { name: 'Change network source' }));
    expect(changeSource).toHaveBeenCalledExactlyOnceWith(BASE_SEPOLIA);

    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    await screen.findByRole('heading', { name: 'Your payment link is ready' });
  });

  it('says so when the page itself fails', async () => {
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(() => {
      throw new Error('no entropy');
    });
    openForm();
    type(addressField(), MERCHANT);
    submit();

    expect((await screen.findByRole('alert')).textContent).toBe(
      'Something went wrong on this page. No link was created.',
    );
  });

  it('forgets its answer when the merchant has changed the form meanwhile', async () => {
    let answer: (isAccepted: Uint8Array) => void = () => undefined;
    const call = () =>
      new Promise<Uint8Array>((resolve) => {
        answer = resolve;
      });
    openForm(reading({ call }));
    type(addressField(), MERCHANT);
    submit();
    screen.getByRole('button', { name: 'Create payment link...', busy: true });

    type(amountField(), '7');
    await act(async () => {
      answer(Uint8Array.of(1));
      await Promise.resolve();
    });

    expect(screen.queryByRole('heading', { name: 'Your payment link is ready' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Create payment link' })).toBeDefined();
  });
});

describe('a new payment link', () => {
  it('takes the place of the form and the focus', async () => {
    openForm();
    await createLink();

    await focusMovesTo(() => screen.getByRole('heading', { name: 'Your payment link is ready' }));
    expect(screen.queryByRole('button', { name: 'Create payment link' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Copy Base Sepolia/ })).toBeNull();
    expect(document.title).toContain('Your payment link is ready');
  });

  it('says that it takes any amount when the merchant left it empty', async () => {
    openForm();
    type(amountField(), '');
    await createLink();

    expect(createdPayment().terms.amount).toBeUndefined();
    expect(screen.getByText('It takes any amount of USDC on Base Sepolia, any number of times.')).toBeDefined();
  });

  it('warns about an address that is a contract', async () => {
    openForm(reading({ getCode: () => Promise.resolve(Uint8Array.of(1)) }));
    await createLink();

    expect(screen.getByText(/^Your address is a contract\./)).toBeDefined();
  });

  it('is copied as a link that opens the mirror it was made on', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    window.history.replaceState(null, '', '/ipfs/cid/#/new');
    openForm({ apiBaseUrl: null, href: (path, state) => formatPayHref(path, state, true) });
    await createLink();
    fireEvent.click(screen.getByRole('button', { name: 'Copy payment link' }));

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      expect.stringMatching(/^http:\/\/localhost(?::\d+)?\/ipfs\/cid\/#\/p\/zkpay1/),
    );
  });

  it('opens everything else in another tab, because this page does not keep it', async () => {
    openForm();
    await createLink();

    const links = screen.getAllByRole<HTMLAnchorElement>('link');
    expect(links.map(({ target }) => target)).toEqual(links.map(() => '_blank'));
  });

  it('makes room for another one with the same terms', async () => {
    openForm();
    type(amountField(), '7.50');
    await createLink();
    fireEvent.click(screen.getByRole('button', { name: 'Create another link' }));

    expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Create a payment link' }));
    expect(addressField().value).toBe(MERCHANT);
    expect(amountField().value).toBe('7.50');
  });

  it('works on Solana', async () => {
    openForm({ options: { openReader: () => createSolanaFixtureReader() } }, everythingOpen());
    choose('Network', 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');
    type(addressField(), 'So11111111111111111111111111111111111111112');
    submit();

    await screen.findByText('It takes 10.00 USDC on Solana.');
  });
});

describe('registering a link', () => {
  const button = () => screen.queryByRole('button', { name: 'Register this link' });

  function register(): void {
    const found = button();
    if (found === null) throw new Error('Nothing to register');
    fireEvent.click(found);
  }

  it('tells zkpay about it only when the merchant asks for it', async () => {
    openForm();
    await createLink();
    expect(screen.getByText('Register it before you send it')).toBeDefined();
    expect(screen.getByText(/^USDC is then forwarded automatically once 1\.00 USDC is waiting\./)).toBeDefined();
    expect(fetchFn).not.toHaveBeenCalled();

    register();
    const done = (await screen.findByText('Registered')).closest('[data-slot=alert]');

    expect(done).not.toBeNull();
    expect(document.activeElement?.contains(done)).toBe(true);
    expect(document.activeElement).not.toBe(document.body);
    expect(button()).toBeNull();
    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    const body = JSON.parse(init?.body as string) as { readonly id: string; readonly deposit_address: string };
    expect(url).toBe('https://api.example.test/v2/payments');
    expect(decodeId(body.id)).toEqual(createdPayment());
    expect(document.querySelector('[data-slot=address-groups]')?.textContent).toBe(body.deposit_address);
  });

  it.each([
    [
      'why zkpay refused it',
      () => Promise.resolve(Response.json({ error: { message: 'Base Sepolia is not enabled.' } }, { status: 422 })),
      'zkpay refused the linkzkpay says: Base Sepolia is not enabled.Wait a minute and try again, or forward the money yourself.',
    ],
    [
      'that no answer came',
      () => Promise.reject(new TypeError('Failed to fetch')),
      'Your browser got no answer from zkpayWait a minute and try again, or forward the money yourself.',
    ],
  ])('says %s, and lets the merchant try again', async (_what, answer, message) => {
    fetchFn.mockImplementationOnce(answer);
    openForm();
    await createLink();

    register();
    expect((await screen.findByRole('alert')).textContent).toBe(message);

    register();
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => {
      expect(button()).toBeNull();
    });
  });

  it('is offered for a listed token that the merchant found by its address', async () => {
    openForm();
    chooseAnotherToken(BASE_SEPOLIA_USDC);
    await createLink();

    expect(button()).not.toBeNull();
  });

  it('starts over with the next link', async () => {
    openForm();
    await createLink();
    register();
    await waitFor(() => {
      expect(button()).toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create another link' }));
    await createLink();

    expect(button()).not.toBeNull();
  });

  it.each([
    ['on a mirror', { apiBaseUrl: null }, undefined],
    ['for a token that zkpay does not list', {}, UNLISTED],
  ])('is not offered %s, where the merchant forwards the money', async (_where, environment, token) => {
    openForm(environment);
    if (token !== undefined) chooseAnotherToken(token);
    await createLink();

    expect(button()).toBeNull();
    expect(screen.getByText('You forward the money yourself')).toBeDefined();
    expect(screen.getByRole('link', { name: /^Open the forward page/ }).getAttribute('href')).toMatch(
      /^\/x\/zkpay1\w+#area=forward$/,
    );
  });
});
