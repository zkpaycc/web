// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../test/fake-socket.ts';
import { press } from '../../test/page.ts';
import { paymentAnswer, transferAnswer, zkpayKnowing } from '../../test/payment-answer.ts';
import { evmNetworkOf, mint } from '../../test/payments.ts';
import { openPage } from '../../test/render.tsx';

const SHOP = 'https://shop.example';
const SHOP_LINKS = { redirect_url: `${SHOP}/thanks`, cancel_url: `${SHOP}/cart` };
const ANOTHER_COIN = 'eip155:8453/erc20:0xfde4C96c8593536E31F229EA8f37b2ADa2699bb2';
const BACK = 'Back to shop.example';
const RETURN = 'Return to shop.example';

const arrived = (confirmed: string, pending = '0'): Partial<Payment> => ({
  received: { confirmed, pending },
  transfers: [transferAnswer(pending === '0' ? confirmed : pending, { status: pending === '0' ? 'confirmed' : 'detected' })],
});

const NOTHING: Partial<Payment> = {};
const SEEN: Partial<Payment> = { status: 'seen', ...arrived('0', '25000000') };
const PARTIAL: Partial<Payment> = { status: 'partial', ...arrived('20000000') };
const PAID: Partial<Payment> = { status: 'paid', ...arrived('25000000') };
const UNFINISHED: readonly [string, Partial<Payment>][] = [
  ['a part has arrived', PARTIAL],
  ['too little has arrived', { status: 'below_minimum', ...arrived('100') }],
  [
    'another coin has arrived',
    { status: 'wrong_asset', transfers: [transferAnswer('25000000', { match: 'wrong_asset', asset: ANOTHER_COIN })] },
  ],
];

interface Shop {
  readonly postMessage: ReturnType<typeof vi.fn>;
  readonly hears: () => readonly (string | undefined)[];
}

function shopThatOpenedThis(): Shop {
  const postMessage = vi.fn();
  vi.stubGlobal('opener', { postMessage });
  return {
    postMessage,
    hears: () => postMessage.mock.calls.map(([message]) => (message as { type: string }).type.split(':').at(-1)),
  };
}

const atTheShop = () => [...screen.queryAllByRole('link'), ...screen.queryAllByRole('button')]
  .map(({ textContent }) => textContent)
  .filter((text) => text.includes('shop.example'));

let single: MintedId;
let channel: MintedId;
beforeAll(async () => {
  [single, channel] = await Promise.all([mint(), mint({ amount: null })]);
});

let close: ReturnType<typeof vi.fn>;
beforeEach(() => {
  close = vi.fn();
  vi.stubGlobal('close', close);
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.opened.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const answerFor = (payment: MintedId, changes: Partial<Payment>): Payment =>
  paymentAnswer(payment, {
    ...SHOP_LINKS,
    ...(payment === channel ? { kind: 'per_customer', amount: null } : {}),
    ...changes,
  });

function open(payment: MintedId, changes: Partial<Payment>, fragment = ''): void {
  openPage(`/p/${payment.id}${fragment}`, {
    apiBaseUrl: 'https://api.example.test',
    realtimeBaseUrl: 'https://rt.example.test',
    options: { openReader: () => evmNetworkOf(payment), fetchFn: zkpayKnowing(answerFor(payment, changes)) },
  });
}

const openPopup = (payment: MintedId, changes: Partial<Payment>): void => {
  open(payment, changes, `#mode=popup&opener=${encodeURIComponent(SHOP)}`);
};

async function push(payment: MintedId, changes: Partial<Payment>): Promise<void> {
  const [socket] = await waitFor(() => {
    expect(FakeSocket.opened).not.toHaveLength(0);
    return FakeSocket.opened;
  });
  act(() => {
    if (socket?.readyState !== FakeSocket.OPEN) socket?.open();
    socket?.receive(JSON.stringify({ payment: answerFor(payment, changes) }));
  });
}

describe('the way back from a checkout that the shop redirected to', () => {
  it('leads to the cart while nothing is paid', async () => {
    open(single, NOTHING);

    expect((await screen.findByRole('link', { name: BACK })).getAttribute('href')).toBe(`${SHOP}/cart`);
  });

  it.each(UNFINISHED)('leads to the cart when %s', async (_what, changes) => {
    open(single, changes);

    expect((await screen.findByRole('link', { name: BACK })).getAttribute('href')).toBe(`${SHOP}/cart`);
    expect(atTheShop()).toEqual([BACK]);
  });

  it('is missing while the whole amount is on its way, where a cart invites to pay twice', async () => {
    open(single, SEEN);

    expect(await screen.findByText(/You can close this page - the payment still counts\./)).toBeDefined();
    expect(atTheShop()).toEqual([]);
  });

  it.each<[string, Partial<Payment>]>([
    ['the payment is paid', PAID],
    ['the whole amount is seen with Fast Return', { ...SEEN, return_on: 'detected' }],
  ])('leads to the page after paying once %s', async (_what, changes) => {
    open(single, { ...changes, auto_redirect_seconds: 5 });

    expect((await screen.findByRole('link', { name: RETURN })).getAttribute('href')).toBe(`${SHOP}/thanks`);
    expect(atTheShop()).toEqual([RETURN]);
  });

  it('leads from a channel to the cart, and to the page after paying once money has arrived', async () => {
    open(channel, NOTHING);
    expect((await screen.findByRole('link', { name: BACK })).getAttribute('href')).toBe(`${SHOP}/cart`);

    await push(channel, { status: 'arrivals', ...arrived('3000000') });

    expect((await screen.findByRole('link', { name: RETURN })).getAttribute('href')).toBe(`${SHOP}/thanks`);
    expect(atTheShop()).toEqual([RETURN]);
  });

  it('leads from a channel to the only link that the shop gave', async () => {
    open(channel, { cancel_url: null });

    expect((await screen.findByRole('link', { name: BACK })).getAttribute('href')).toBe(`${SHOP}/thanks`);
  });
});

describe('the way back from a checkout in a popup', () => {
  let shop: Shop;
  beforeEach(() => {
    shop = shopThatOpenedThis();
  });

  const leave = async (name: string): Promise<void> => {
    await screen.findByRole('button', { name });
    shop.postMessage.mockClear();
    press(name);
  };

  it('closes the window and says that the payer left, while nothing is paid', async () => {
    openPopup(single, NOTHING);
    await leave(BACK);

    expect(shop.hears()).toEqual(['cancelled']);
    expect(close).toHaveBeenCalledOnce();
  });

  it.each([...UNFINISHED, ['the whole amount is on its way', SEEN] as const])(
    'only closes the window when %s, because that is neither paid nor cancelled',
    async (_what, changes) => {
      openPopup(single, changes);
      await leave(BACK);

      expect(shop.hears()).toEqual([]);
      expect(close).toHaveBeenCalledOnce();
    },
  );

  it.each<[string, Partial<Payment>]>([
    ['the payment is paid', PAID],
    ['the whole amount is seen with Fast Return', { ...SEEN, return_on: 'detected' }],
  ])('closes the window and says that the payer is done once %s', async (_what, changes) => {
    openPopup(single, changes);
    await leave(RETURN);

    expect(shop.hears()).toEqual(['done']);
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes the window of a channel as done once money has arrived, and never opens the shop in it', async () => {
    openPopup(channel, NOTHING);
    await screen.findByRole('button', { name: BACK });
    await push(channel, { status: 'arrivals', ...arrived('3000000') });
    await leave(RETURN);

    expect(shop.hears()).toEqual(['done']);
    expect(close).toHaveBeenCalledOnce();
    expect(atTheShop()).toEqual([RETURN]);
    expect(screen.queryByRole('link', { name: /shop\.example/ })).toBeNull();
  });

  it('tells the shop of every change, also of one that is neither seen nor paid', async () => {
    openPopup(single, NOTHING);
    await screen.findByRole('button', { name: BACK });
    await push(single, { ...PARTIAL, sequence: 2 });
    await screen.findByRole('heading', { name: 'Received 20.00 USDC of 25.00 USDC' });
    await push(single, { ...PAID, sequence: 3 });
    await screen.findByRole('heading', { name: 'Paid in full' });

    const messages = shop.postMessage.mock.calls.map(([message]) => message as { type: string; status?: string });
    expect(messages.map(({ type, status }) => [type.split(':').at(-1), status])).toEqual([
      ['ready', undefined],
      ['status', 'waiting'],
      ['status', 'partial'],
      ['status', 'paid'],
      ['seen', 'paid'],
      ['paid', 'paid'],
    ]);
  });

  it('opens the record in a new tab, so that the checkout stays in the window', async () => {
    openPopup(single, NOTHING);

    const record = await screen.findByRole('link', { name: /^Read-only record/ });
    expect(record.getAttribute('target')).toBe('_blank');
  });
});

describe('the return that the checkout makes by itself', () => {
  const SECONDS = 5;
  let shop: Shop;
  beforeEach(() => {
    shop = shopThatOpenedThis();
  });

  const pass = (seconds: number): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(seconds * 1_000));
  const countdown = (): string | undefined => screen.queryByText(/^Returning to shop\.example in/)?.textContent;

  const openWaiting = async (changes: Partial<Payment> = {}): Promise<void> => {
    openPopup(single, { auto_redirect_seconds: SECONDS, ...changes });
    await screen.findByText('Waiting for your payment');
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  };

  it('counts down once the payment arrives while the payer watches', async () => {
    await openWaiting();
    await push(single, { ...PAID, auto_redirect_seconds: SECONDS, sequence: 2 });
    expect(countdown()).toBe('Returning to shop.example in 5s');

    await pass(SECONDS - 1);
    expect(close).not.toHaveBeenCalled();
    await pass(1);

    expect(shop.hears().filter((type) => type === 'done')).toHaveLength(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('goes on counting when the confirmation arrives in between', async () => {
    await openWaiting({ return_on: 'detected' });
    const fast = { return_on: 'detected', auto_redirect_seconds: SECONDS } as const;
    await push(single, { ...SEEN, ...fast, sequence: 2 });
    await pass(3);
    await push(single, { ...PAID, ...fast, sequence: 3 });
    expect(countdown()).toBe('Returning to shop.example in 2s');

    await pass(2);

    expect(close).toHaveBeenCalledOnce();
  });

  it('never leaves a payment that was already paid when the page opened', async () => {
    openPopup(single, { ...PAID, auto_redirect_seconds: SECONDS });
    await screen.findByRole('button', { name: RETURN });
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    await pass(SECONDS * 2);

    expect(countdown()).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it('stops for good when the payer stays', async () => {
    await openWaiting();
    await push(single, { ...PAID, auto_redirect_seconds: SECONDS, sequence: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Stay for receipt' }));
    await push(single, { ...PAID, auto_redirect_seconds: SECONDS, settlement_status: 'pending', sequence: 3 });
    await pass(SECONDS * 2);

    expect(countdown()).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it('stops for good when the payer opens the receipt', async () => {
    await openWaiting();
    await push(single, { ...PAID, auto_redirect_seconds: SECONDS, sequence: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'View receipt' }));
    await pass(SECONDS * 2);

    expect(close).not.toHaveBeenCalled();
  });
});
