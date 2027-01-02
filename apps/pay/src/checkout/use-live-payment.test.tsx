// @vitest-environment jsdom
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import type { Payment } from '@zkpay/sdk';
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEip155FixtureReader } from '../../test/chain-fixtures.ts';
import { FakeSocket } from '../../test/fake-socket.ts';
import { paymentAnswer, settlementAnswer, transferAnswer, zkpayKnowing } from '../../test/payment-answer.ts';
import { hears } from '../../test/page.ts';
import { evmNetworkOf, mint } from '../../test/payments.ts';
import { openCheckout } from '../../test/render.tsx';

const API = 'https://api.example.test';
const REALTIME = 'https://rt.example.test';
const ASKED = 25_000_000n;
const HALF_A_MINUTE = 30_000;

const statusHeading = () => screen.getByRole('heading', { level: 1 }).textContent;
function firstSocket(): FakeSocket {
  const [opened] = FakeSocket.opened;
  if (opened === undefined) throw new Error('The page opened no socket');
  return opened;
}
const pass = (milliseconds: number): Promise<unknown> => act(() => vi.advanceTimersByTimeAsync(milliseconds));

let payment: MintedId;
beforeAll(async () => {
  payment = await mint();
});

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.opened.length = 0;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('a payment that zkpay knows', () => {
  let sequence = 1;
  const push = (changes: Partial<Payment>): void => {
    sequence += 1;
    act(() => {
      firstSocket().receive(
        JSON.stringify({ payment: paymentAnswer(payment, { sequence, ...changes }) }),
      );
    });
  };

  beforeEach(async () => {
    sequence = 1;
    openCheckout(payment, createEip155FixtureReader({ deposit: payment.deposit.address }), {
      apiBaseUrl: API,
      realtimeBaseUrl: REALTIME,
      options: { fetchFn: zkpayKnowing(paymentAnswer(payment)) },
    });
    const socket = await waitFor(firstSocket);
    act(() => {
      socket.open();
    });
  });

  it('changes on the page the moment zkpay has news, and says so without moving the focus', async () => {
    const button = await screen.findByRole('button', { name: 'Problem with your payment?' });
    button.focus();

    push({ status: 'paid', received: { confirmed: '25000000', pending: '0' }, transfers: [transferAnswer('25000000')] });

    expect(statusHeading()).toBe('Paid in full');
    await hears(/^Paid in full/);
    expect(document.activeElement).toBe(button);
  });

  it('keeps the latest news when an older answer arrives after it', async () => {
    push({ status: 'paid', received: { confirmed: '25000000', pending: '0' }, sequence: 3 });
    vi.useFakeTimers();
    act(() => {
      firstSocket().close();
    });
    await pass(5_000);

    expect(statusHeading()).toBe('Paid in full');
  });

  it.each(['paid', 'overpaid'])('is followed until it is "%s" and the money is with the recipient', (status) => {
    const paid = { status, received: { confirmed: '25000000', pending: '0' } };

    push({ ...paid, settlement_status: 'pending' });
    expect(firstSocket().readyState).toBe(FakeSocket.OPEN);

    push({ ...paid, settlement_status: 'forwarded', settlements: [settlementAnswer()] });
    expect(firstSocket().readyState).toBe(FakeSocket.CLOSED);
  });
});

describe('an address that takes many payments', () => {
  const RETURN_LINK = 'Return to shop.acme.example';

  it('leads the payer back to the shop once new money has arrived, and not before', async () => {
    const open = await mint({ amount: null });
    const answer = (confirmed: string, sequence = 1): Payment =>
      paymentAnswer(open, {
        sequence,
        kind: 'per_customer',
        amount: null,
        status: 'arrivals',
        received: { confirmed, pending: '0' },
        redirect_url: 'https://shop.acme.example/wallet',
        transfers: [transferAnswer(confirmed)],
      });
    openCheckout(open, createEip155FixtureReader({ deposit: open.deposit.address }), {
      apiBaseUrl: API,
      realtimeBaseUrl: REALTIME,
      options: { fetchFn: zkpayKnowing(answer('10000000')) },
    });
    await screen.findByRole('heading', { name: 'Payments received' });
    const socket = await waitFor(firstSocket);
    expect(screen.queryByRole('link', { name: RETURN_LINK })).toBeNull();

    act(() => {
      socket.receive(JSON.stringify({ payment: answer('30000000', 2) }));
    });

    expect(screen.getByRole('link', { name: RETURN_LINK })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'View receipt' })).toBeNull();
    expect(screen.queryByText('Your transaction')).toBeNull();
  });

  it('asks for a payment when it already holds the money of others', async () => {
    const open = await mint({ amount: null });
    openCheckout(open, evmNetworkOf(open, 5_000_000n));

    expect(await screen.findByText('Checking')).toBeDefined();
    expect(statusHeading()).toBe('Send any amount of USDC');
  });
});

describe('a payment that zkpay does not know', () => {
  const readBalance = vi.fn<() => void>();
  let balance: bigint;

  beforeEach(async () => {
    balance = 0n;
    const reader = createEip155FixtureReader({ deposit: payment.deposit.address });
    vi.useFakeTimers();
    openCheckout(
      payment,
      {
        ...reader,
        call: async (request: Parameters<typeof reader.call>[0]) => {
          readBalance();
          return createEip155FixtureReader({ deposit: payment.deposit.address, balance }).call(request);
        },
      },
      {
        apiBaseUrl: API,
        realtimeBaseUrl: REALTIME,
        options: { fetchFn: () => Promise.resolve(new Response(null, { status: 404 })) },
      },
    );
    await pass(0);
    expect(screen.getByText('Waiting for your payment')).toBeDefined();
  });

  it('is followed through its balance, without a socket', async () => {
    balance = ASKED;
    await pass(HALF_A_MINUTE);

    expect(statusHeading()).toBe('We see your payment: 25.00 USDC');
    expect(FakeSocket.opened).toEqual([]);
  });

  it('stays seen after a forward has emptied the address', async () => {
    balance = ASKED;
    await pass(HALF_A_MINUTE);
    balance = 0n;
    await pass(HALF_A_MINUTE);

    expect(statusHeading()).toBe('We see your payment: 25.00 USDC');
  });

  it('is left alone once the payer has closed the page', async () => {
    cleanup();
    readBalance.mockClear();
    await pass(10 * HALF_A_MINUTE);
    expect(readBalance).not.toHaveBeenCalled();
  });
});
