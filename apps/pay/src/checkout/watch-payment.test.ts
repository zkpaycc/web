// @vitest-environment jsdom
import type { Payment } from '@zkpay/sdk';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../test/fake-socket.ts';
import { paymentAnswer } from '../../test/payment-answer.ts';
import { mint } from '../../test/payments.ts';
import { watchPayment } from './watch-payment.ts';

const SECOND = 1_000;
const API = 'https://api.example.test';

let waiting: Payment;
let paid: Payment;
beforeAll(async () => {
  const minted = await mint();
  waiting = paymentAnswer(minted);
  paid = paymentAnswer(minted, { status: 'paid' });
});

const fetchFn = vi.fn<typeof fetch>();
const onPayment = vi.fn<(payment: Payment) => void>();
let stop: () => void;

function watch(realtimeBaseUrl: string | null): void {
  stop = watchPayment({ id: waiting.id, apiBaseUrl: API, realtimeBaseUrl, fetchFn, onPayment });
}

const setJitter = (share: number): void => {
  vi.spyOn(Math, 'random').mockReturnValue(share);
};
const pass = (milliseconds: number): Promise<unknown> => vi.advanceTimersByTimeAsync(milliseconds);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeSocket);
  FakeSocket.opened.length = 0;
  fetchFn.mockReset().mockImplementation(() => Promise.resolve(Response.json(waiting, { headers: { etag: '"1"' } })));
  onPayment.mockReset();
  setJitter(0.5);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('without a socket', () => {
  beforeEach(() => {
    watch(null);
  });

  it('asks the API every five seconds', async () => {
    await pass(4 * SECOND);
    expect(fetchFn).not.toHaveBeenCalled();

    await pass(6 * SECOND);

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`${API}/v2/payments/${waiting.id}`);
    expect(onPayment).toHaveBeenCalledWith(waiting);
    expect(FakeSocket.opened).toEqual([]);
  });

  it('tells the API what it knows, and takes "unchanged" for no news', async () => {
    await pass(5 * SECOND);
    fetchFn.mockImplementation(() => Promise.resolve(new Response(null, { status: 304 })));

    await pass(5 * SECOND);

    expect(new Headers(fetchFn.mock.calls[1]?.[1]?.headers).get('if-none-match')).toBe('"1"');
    expect(onPayment).toHaveBeenCalledOnce();
  });

  it('rests while nobody can see the page', async () => {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await pass(60 * SECOND);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('asks and tells nothing any more once it is stopped', async () => {
    const answer = Promise.withResolvers<Response>();
    fetchFn.mockReturnValue(answer.promise);
    await pass(5 * SECOND);

    stop();
    answer.resolve(Response.json(paid));
    await pass(60 * SECOND);

    expect(fetchFn).toHaveBeenCalledOnce();
    expect(onPayment).not.toHaveBeenCalled();
  });
});

describe('with a socket', () => {
  const socket = (index = 0): FakeSocket => {
    const opened = FakeSocket.opened[index];
    if (opened === undefined) throw new Error(`No socket ${String(index)}`);
    return opened;
  };
  beforeEach(() => {
    watch('https://rt.example.test/');
  });

  it('gets the news pushed, without asking the API', async () => {
    socket().open();
    socket().receive(JSON.stringify({ payment: paid }));
    await pass(60 * SECOND);

    expect(socket().url).toBe(`wss://rt.example.test/v2/payments/${waiting.id}/ws`);
    expect(onPayment).toHaveBeenCalledWith(paid);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each(['pong', '{"payment":', '{"payment":{"status":"paid"}}', 'null'])('ignores the frame %s', (frame) => {
    socket().open();
    socket().receive(frame);
    expect(onPayment).not.toHaveBeenCalled();
  });

  it('pings, so that nothing on the way closes a quiet socket', async () => {
    socket().open();
    await pass(50 * SECOND);
    expect(socket().sent).toEqual(['ping', 'ping']);
  });

  it('asks the API while the socket is closed, and once more when it is back', async () => {
    socket().open();
    socket().close();
    await pass(1 * SECOND);
    expect(fetchFn).not.toHaveBeenCalled();
    await pass(4 * SECOND);
    expect(fetchFn).toHaveBeenCalledOnce();

    socket(1).open();
    await pass(60 * SECOND);

    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('waits longer after every failure, up to half a minute', async () => {
    const pauses: number[] = [];
    for (let failure = 0; failure < 7; failure += 1) {
      const from = Date.now();
      socket(failure).close();
      while (FakeSocket.opened.length === failure + 1) await pass(SECOND);
      pauses.push((Date.now() - from) / SECOND);
    }
    expect(pauses).toEqual([1, 2, 4, 8, 16, 30, 30]);
  });

  it('does not come back at the same moment as every other page', async () => {
    setJitter(0);
    socket().close();
    await pass(0.8 * SECOND);
    expect(FakeSocket.opened).toHaveLength(2);

    setJitter(1);
    socket(1).close();
    await pass(2.3 * SECOND);
    expect(FakeSocket.opened).toHaveLength(2);
    await pass(0.1 * SECOND);
    expect(FakeSocket.opened).toHaveLength(3);
  });

  it('starts over with short pauses after it was open', async () => {
    socket().close();
    await pass(1 * SECOND);
    socket(1).close();
    await pass(2 * SECOND);
    socket(2).open();
    socket(2).close();

    await pass(1 * SECOND);

    expect(FakeSocket.opened).toHaveLength(4);
  });

  it('closes the socket for good once it is stopped', async () => {
    socket().open();

    stop();
    socket().receive(JSON.stringify({ payment: paid }));
    await pass(60 * SECOND);

    expect(socket().readyState).toBe(FakeSocket.CLOSED);
    expect(FakeSocket.opened).toHaveLength(1);
    expect(fetchFn).not.toHaveBeenCalled();
    expect(onPayment).not.toHaveBeenCalled();
  });
});
