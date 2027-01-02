// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../test/fake-socket.ts';
import { hears, press, pressOnceThere } from '../../test/page.ts';
import { paymentAnswer, transferAnswer, zkpayKnowing } from '../../test/payment-answer.ts';
import { BSC, evmNetworkOf, mint } from '../../test/payments.ts';
import { openPage } from '../../test/render.tsx';
import { evmWallet, installEvmWallet } from '../../test/wallets.ts';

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
  [
    'the money has arrived on another network',
    { status: 'wrong_network', transfers: [transferAnswer('25000000', { match: 'wrong_network', network: BSC })] },
  ],
];
const ARRIVED_ON_CHANNEL: Partial<Payment> = { status: 'arrivals', ...arrived('3000000') };
const DONE: readonly [string, Partial<Payment>][] = [
  ['the payment is paid', PAID],
  ['the whole amount is seen with Fast Return', { ...SEEN, return_on: 'detected' }],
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

const zkpayIsDown: typeof fetch = () => Promise.reject(new TypeError('Failed to fetch'));

let balance: bigint;
beforeEach(() => {
  balance = 0n;
});
const networkWithBalanceOf = (payment: MintedId): object =>
  new Proxy({}, { get: (_, name) => Reflect.get(evmNetworkOf(payment, balance), name) as unknown });

function open(payment: MintedId, answer: Partial<Payment> | 'down', fragment = ''): void {
  const fetchFn = answer === 'down' ? zkpayIsDown : zkpayKnowing(answerFor(payment, answer));
  openPage(`/p/${payment.id}${fragment}`, {
    apiBaseUrl: 'https://api.example.test',
    realtimeBaseUrl: 'https://rt.example.test',
    options: { openReader: () => networkWithBalanceOf(payment), fetchFn },
  });
}

const openPopup = (payment: MintedId, answer: Partial<Payment> | 'down'): void => {
  open(payment, answer, `#mode=popup&opener=${encodeURIComponent(SHOP)}`);
};

async function payFromWallet(name: string): Promise<void> {
  const button = await screen.findByRole<HTMLButtonElement>('button', { name });
  await waitFor(() => {
    expect(button.disabled).toBe(false);
  });
  fireEvent.click(button);
  await screen.findByRole('heading', { name: 'Sent from MetaMask' });
}
const PAY = 'Pay 25.00 USDC with MetaMask';
const installMetaMask = (): void => {
  installEvmWallet('MetaMask', evmWallet(8453, () => `0x${'ab'.repeat(32)}`));
};

let nextSequence = 1;

beforeEach(() => {
  nextSequence = 1;
});

async function push(payment: MintedId, changes: Partial<Payment>): Promise<void> {
  const [socket] = await waitFor(() => {
    expect(FakeSocket.opened).not.toHaveLength(0);
    return FakeSocket.opened;
  });
  nextSequence += 1;
  act(() => {
    if (socket?.readyState !== FakeSocket.OPEN) socket?.open();
    socket?.receive(
      JSON.stringify({ payment: answerFor(payment, { sequence: nextSequence, ...changes }) }),
    );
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

  it('is missing after the payer has sent the payment from a wallet', async () => {
    installMetaMask();
    open(single, NOTHING);
    expect(await screen.findByRole('link', { name: BACK })).toBeDefined();

    await payFromWallet(PAY);

    expect(atTheShop()).toEqual([]);
  });

  it.each(DONE)('leads to the page after paying once %s', async (_what, changes) => {
    open(single, { ...changes, auto_redirect_seconds: 5 });

    expect((await screen.findByRole('link', { name: RETURN })).getAttribute('href')).toBe(`${SHOP}/thanks`);
    expect(atTheShop()).toEqual([RETURN]);
  });

  it('leads from a channel to the cart, and to the page after paying once money has arrived', async () => {
    open(channel, NOTHING);
    expect((await screen.findByRole('link', { name: BACK })).getAttribute('href')).toBe(`${SHOP}/cart`);

    await push(channel, ARRIVED_ON_CHANNEL);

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

  it('only closes the window after the payer has sent the payment from a wallet', async () => {
    installMetaMask();
    openPopup(single, NOTHING);
    await payFromWallet(PAY);
    await leave(BACK);

    expect(shop.hears()).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
  });

  it('only closes the window when zkpay could not say whether anything is paid', async () => {
    openPopup(single, 'down');
    await leave(BACK);

    expect(shop.hears()).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes the window from the receipt too', async () => {
    openPopup(single, PAID);
    await pressOnceThere('View receipt');
    expect(await screen.findByRole('button', { name: 'Back to payment' })).toBeDefined();
    await leave(RETURN);

    expect(shop.hears()).toEqual(['done']);
    expect(close).toHaveBeenCalledOnce();
  });

  it.each(DONE)('closes the window and says that the payer is done once %s', async (_what, changes) => {
    openPopup(single, changes);
    await leave(RETURN);

    expect(shop.hears()).toEqual(['done']);
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes the window of a channel as done once money has arrived, and never opens the shop in it', async () => {
    openPopup(channel, NOTHING);
    await screen.findByRole('button', { name: BACK });
    await push(channel, ARRIVED_ON_CHANNEL);
    await leave(RETURN);

    expect(shop.hears()).toEqual(['done']);
    expect(close).toHaveBeenCalledOnce();
    expect(atTheShop()).toEqual([RETURN]);
    expect(screen.queryByRole('link', { name: /shop\.example/ })).toBeNull();
  });

  it.each<readonly [string, Partial<Payment>]>([
    ['is in another coin', { transfers: [transferAnswer('3000000', { match: 'wrong_asset', asset: ANOTHER_COIN })] }],
    ['is too little to forward', { ...arrived('100'), exceptions: ['below_minimum'] }],
    ['is not confirmed yet', arrived('0', '3000000')],
  ])('only closes the window of a channel when the money that arrived %s', async (_what, changes) => {
    openPopup(channel, NOTHING);
    await screen.findByRole('button', { name: BACK });
    await push(channel, { status: 'arrivals', ...changes, sequence: 2 });
    await screen.findByRole('link', { name: /^Latest: / });
    await leave(BACK);

    expect(shop.hears()).toEqual([]);
    expect(close).toHaveBeenCalledOnce();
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
    await pressOnceThere('Payment details');

    const record = screen.getByRole('link', { name: /^Read-only record/ });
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
  const countdown = (): string | undefined => screen.queryByRole('timer')?.textContent;

  const stopTheClock = (): void => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  };

  const openWaiting = async (answer: Partial<Payment> | 'down' = {}): Promise<void> => {
    openPopup(single, answer === 'down' ? answer : { auto_redirect_seconds: SECONDS, ...answer });
    await screen.findByText('Waiting for your payment');
    stopTheClock();
  };
  const PAID_WITH_RETURN: Partial<Payment> = { ...PAID, auto_redirect_seconds: SECONDS, sequence: 3 };
  const FAST_RETURN: Partial<Payment> = { return_on: 'detected', auto_redirect_seconds: SECONDS };

  it('counts down once the payment arrives while the payer watches', async () => {
    await openWaiting();
    await push(single, PAID_WITH_RETURN);
    expect(countdown()).toBe('Returning to shop.example in 5s');
    await hears(/^Paid in full\. .*Returning to shop\.example in 5s$/);

    await pass(SECONDS - 1);
    expect(countdown()).toBe('Returning to shop.example in 1s');
    await hears(/in 5s$/);
    expect(close).not.toHaveBeenCalled();
    await pass(SECONDS);

    expect(shop.hears().filter((type) => type === 'done')).toHaveLength(1);
    expect(close).toHaveBeenCalledOnce();
  });

  it('is announced when it starts for money that the page has already told of, and staying is not', async () => {
    openPopup(single, 'down');
    stopTheClock();
    await vi.waitFor(() => screen.getByText('Waiting for your payment'));
    balance = 25_000_000n;
    await pass(15);
    await hears(/^We see your payment/);
    await push(single, { ...SEEN, ...FAST_RETURN, sequence: 2 });

    expect(countdown()).toBe('Returning to shop.example in 5s');
    await hears(/Returning to shop\.example in 5s$/);
    press('Stay here');
    await pass(1);

    expect(countdown()).toBeUndefined();
    await hears(/Returning to shop\.example in 5s$/);
  });

  it('goes on counting when the confirmation arrives in between', async () => {
    await openWaiting({ return_on: 'detected' });
    await push(single, { ...SEEN, ...FAST_RETURN, sequence: 2 });
    await pass(3);
    await push(single, { ...PAID, ...FAST_RETURN, sequence: 3 });
    expect(countdown()).toBe('Returning to shop.example in 2s');

    await pass(2);

    expect(close).toHaveBeenCalledOnce();
  });

  it('starts again from the top when a transfer drops out and comes back', async () => {
    await openWaiting(FAST_RETURN);
    await push(single, { ...SEEN, ...FAST_RETURN, sequence: 2 });
    await pass(3);
    await push(single, { ...FAST_RETURN, sequence: 3 });
    await push(single, { ...SEEN, ...FAST_RETURN, sequence: 4 });

    expect(countdown()).toBe('Returning to shop.example in 5s');
  });

  it('counts down for a payer who watched while zkpay could not be reached', async () => {
    await openWaiting('down');
    await push(single, PAID_WITH_RETURN);
    await pass(SECONDS);

    expect(close).toHaveBeenCalledOnce();
  });

  it('never leaves a payment that was already paid when the page opened', async () => {
    openPopup(single, PAID_WITH_RETURN);
    await screen.findByRole('button', { name: RETURN });
    stopTheClock();
    await pass(SECONDS * 2);

    expect(countdown()).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it('never leaves a channel, which takes more payments', async () => {
    openPopup(channel, { auto_redirect_seconds: SECONDS });
    await screen.findByRole('button', { name: BACK });
    stopTheClock();
    await push(channel, { ...ARRIVED_ON_CHANNEL, auto_redirect_seconds: SECONDS, sequence: 2 });
    expect(screen.getByRole('button', { name: RETURN })).toBeDefined();
    await pass(SECONDS * 2);

    expect(close).not.toHaveBeenCalled();
  });

  it('waits while the payer pays once more, and offers the way back meanwhile', async () => {
    installMetaMask();
    openPopup(single, { ...SEEN, ...FAST_RETURN, return_on: 'confirmed' });
    await pressOnceThere('How to pay again');
    await payFromWallet(PAY);
    stopTheClock();
    await push(single, { ...SEEN, ...FAST_RETURN, sequence: 2 });
    await pass(SECONDS * 2);

    expect(close).not.toHaveBeenCalled();
    expect(atTheShop()).toEqual([RETURN]);
  });

  it('stops for good when the payer leaves by hand, and may come back for the receipt', async () => {
    await openWaiting();
    await push(single, PAID_WITH_RETURN);
    fireEvent(window, new Event('pagehide'));
    await pass(SECONDS * 2);

    expect(countdown()).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it('stops for good when the payer stays', async () => {
    await openWaiting();
    await push(single, PAID_WITH_RETURN);
    fireEvent.click(screen.getByRole('button', { name: 'Stay here' }));
    await push(single, { ...PAID_WITH_RETURN, settlement_status: 'pending', sequence: 4 });
    await pass(SECONDS * 2);

    expect(countdown()).toBeUndefined();
    expect(close).not.toHaveBeenCalled();
  });

  it('stops for good when the payer opens the receipt, also after going back to the payment', async () => {
    await openWaiting();
    await push(single, PAID_WITH_RETURN);
    fireEvent.click(screen.getByRole('button', { name: 'View receipt' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Back to payment' }));
    expect(await screen.findByRole('heading', { name: 'Paid in full' })).toBeDefined();
    await pass(SECONDS * 2);

    expect(close).not.toHaveBeenCalled();
  });
});

describe('the links that a payer can pass on', () => {
  const copied = async (name: string): Promise<unknown> => {
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    await screen.findByRole('button', { name });
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    press(name);
    return writeText.mock.calls[0]?.[0];
  };
  const linkTo = (fragment = ''): string => `${window.location.origin}/p/${single.id}${fragment}`;

  it('lead from the receipt to the receipt', async () => {
    open(single, PAID);
    await pressOnceThere('View receipt');

    expect(await copied('Copy receipt link')).toBe(linkTo('#view=receipt'));
  });

  it('lead to the payment while the network still confirms it', async () => {
    openPopup(single, { ...SEEN, return_on: 'detected' });

    expect(await copied('Copy status link')).toBe(linkTo());
  });
});
