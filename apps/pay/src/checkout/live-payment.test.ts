// @vitest-environment jsdom
import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSocket } from '../../test/fake-socket.ts';
import { setPageHidden } from '../../test/page.ts';
import { paymentAnswer } from '../../test/payment-answer.ts';
import { mint } from '../../test/payments.ts';
import type { ZkpayPayment } from '../zkpay-api.ts';
import { createLivePayment, type LivePaymentSource, type LivePaymentStore } from './live-payment.ts';

const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const API = 'https://api.example.test';
const REALTIME = 'https://rt.example.test/';

let minted: MintedId;
beforeAll(async () => {
  minted = await mint();
});

const answer = {
  payment: (changes?: Partial<ZkpayPayment>) => Promise.resolve(Response.json(paymentAnswer(minted, changes))),
  notFound: () => Promise.resolve(new Response(null, { status: 404 })),
  down: () => Promise.resolve(new Response(null, { status: 503 })),
  busy: (seconds: number) =>
    Promise.resolve(new Response(null, { status: 429, headers: { 'retry-after': String(seconds) } })),
};

describe('createLivePayment', () => {
  const fetchFn = vi.fn<typeof fetch>();
  let live: LivePaymentStore;
  let leave: () => void;

  const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
  const open = (changes: Partial<LivePaymentSource> = {}): Promise<unknown> => {
    live = createLivePayment({ id: minted.id, apiBaseUrl: API, realtimeBaseUrl: REALTIME, fetchFn, ...changes });
    leave = live.subscribe(() => undefined);
    return pass(0);
  };
  const announce = (changes: Partial<ZkpayPayment>): void => {
    FakeSocket.last.announce(paymentAnswer(minted, changes));
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(1);
    FakeSocket.install();
    fetchFn.mockReset().mockImplementation(() => answer.payment());
  });

  afterEach(() => {
    leave();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('asks nobody without a zkpay to ask', async () => {
    await open({ apiBaseUrl: null });
    await pass(MINUTE);

    expect(live.getSnapshot()).toEqual({ kind: 'off' });
    expect(fetchFn).not.toHaveBeenCalled();
    expect(FakeSocket.opened).toEqual([]);
  });

  it('knows the payment as soon as zkpay has answered', async () => {
    const opened = open();
    expect(live.getSnapshot()).toEqual({ kind: 'asking' });
    await opened;

    expect(live.getSnapshot()).toEqual({ kind: 'payment', payment: paymentAnswer(minted), isOutdated: false });
  });

  it('neither opens a socket nor asks again for a payment that nobody registered', async () => {
    fetchFn.mockImplementation(answer.notFound);
    await open();
    await pass(10 * MINUTE);

    expect(live.getSnapshot()).toEqual({ kind: 'not_registered' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(FakeSocket.opened).toEqual([]);
  });

  describe('while zkpay does not answer', () => {
    it('stops waiting after four seconds, and takes the answer when it comes', async () => {
      const slow = Promise.withResolvers<Response>();
      fetchFn.mockReturnValueOnce(slow.promise);
      await open();
      await pass(4 * SECOND - 1);
      expect(live.getSnapshot().kind).toBe('asking');
      await pass(1);
      expect(live.getSnapshot().kind).toBe('silent');

      slow.resolve(Response.json(paymentAnswer(minted)));
      await pass(0);

      expect(live.getSnapshot().kind).toBe('payment');
    });

    it('waits longer after each failed read, up to a minute', async () => {
      const readAt: number[] = [];
      fetchFn.mockImplementation(() => {
        readAt.push(Date.now());
        return answer.down();
      });
      await open();
      await pass(3 * MINUTE);

      expect(live.getSnapshot()).toEqual({ kind: 'silent' });
      expect(readAt.slice(1).map((at, index) => (at - (readAt[index] ?? 0)) / SECOND)).toEqual([10, 20, 40, 60]);
    });

    it('leaves zkpay alone for as long as it asks for, even when the payer comes back to the page', async () => {
      fetchFn.mockImplementationOnce(() => answer.busy(120));
      await open();
      await pass(30 * SECOND);
      setPageHidden(true);
      setPageHidden(false);
      live.refresh();
      await pass(90 * SECOND - 1);
      expect(fetchFn).toHaveBeenCalledTimes(1);

      await pass(1);

      expect(live.getSnapshot().kind).toBe('payment');
    });

    it('asks again at once when the payer wants to know', async () => {
      fetchFn.mockImplementationOnce(answer.down);
      await open();
      expect(live.getSnapshot().kind).toBe('silent');

      live.refresh();
      await pass(0);

      expect(live.getSnapshot().kind).toBe('payment');
    });
  });

  describe('a known payment', () => {
    it('is read every five seconds without a socket, counted from the last answer', async () => {
      await open({ realtimeBaseUrl: null });
      const slow = Promise.withResolvers<Response>();
      fetchFn.mockReturnValueOnce(slow.promise);
      await pass(13 * SECOND);
      expect(fetchFn).toHaveBeenCalledTimes(2);

      slow.resolve(Response.json(paymentAnswer(minted)));
      await pass(5 * SECOND - 1);
      expect(fetchFn).toHaveBeenCalledTimes(2);
      await pass(1);

      expect(fetchFn).toHaveBeenCalledTimes(3);
      expect(FakeSocket.opened).toEqual([]);
    });

    it('stays on the page when a later answer does not know it', async () => {
      await open({ realtimeBaseUrl: null });
      fetchFn.mockImplementationOnce(answer.notFound);
      await pass(5 * SECOND);
      expect(live.getSnapshot()).toMatchObject({ kind: 'payment', isOutdated: false });

      await pass(10 * SECOND);

      expect(fetchFn).toHaveBeenCalledTimes(3);
    });

    it('is outdated after three failed reads in a row, until zkpay is back', async () => {
      await open({ realtimeBaseUrl: null });
      fetchFn.mockImplementation(answer.down);
      await pass(35 * SECOND - 1);
      expect(live.getSnapshot()).toMatchObject({ kind: 'payment', isOutdated: false });
      await pass(1);
      expect(live.getSnapshot()).toMatchObject({ kind: 'payment', isOutdated: true });

      fetchFn.mockImplementation(() => answer.payment({ sequence: 2 }));
      await pass(40 * SECOND);

      expect(live.getSnapshot()).toMatchObject({ payment: { sequence: 2 }, isOutdated: false });
    });
  });

  describe('its socket', () => {
    it('opens once the payment is known', async () => {
      fetchFn.mockImplementationOnce(answer.down);
      await open();
      await pass(10 * SECOND - 1);
      expect(FakeSocket.opened).toEqual([]);

      await pass(1);

      expect(FakeSocket.last.url).toBe(`wss://rt.example.test/v2/payments/${minted.id}/ws`);
    });

    it('has the payment read again when it opens, so that no news falls between the two', async () => {
      await open();
      fetchFn.mockImplementation(() => answer.payment({ sequence: 2, status: 'seen' }));

      FakeSocket.last.open();
      await pass(0);

      expect(live.getSnapshot()).toMatchObject({ payment: { status: 'seen' } });
    });

    it('brings the news, so that one read a minute is enough', async () => {
      await open();
      FakeSocket.last.open();
      await pass(0);
      fetchFn.mockClear();

      announce({ sequence: 2, status: 'seen' });
      expect(live.getSnapshot()).toMatchObject({ payment: { status: 'seen' } });

      await pass(MINUTE - 1);
      expect(fetchFn).not.toHaveBeenCalled();
      await pass(1);
      expect(fetchFn).toHaveBeenCalledTimes(1);
    });

    it('changes nothing with news that others have overtaken', async () => {
      await open();
      announce({ sequence: 5, status: 'seen' });

      announce({ sequence: 4, status: 'waiting' });
      FakeSocket.last.open();
      await pass(0);

      expect(live.getSnapshot()).toMatchObject({ payment: { sequence: 5, status: 'seen' } });
    });

    it('takes news with the same number, because a retired address is no change of the payment', async () => {
      await open();

      announce({ destination_retired_at: '2026-12-24T00:00:00Z' });

      expect(live.getSnapshot()).toMatchObject({ payment: { destination_retired_at: '2026-12-24T00:00:00Z' } });
    });

    it.each(['oops', 'null', '{"type":"payment.updated"}', '{"payment":{"status":"paid"}}'])('ignores %s', async (frame) => {
      await open();
      const before = live.getSnapshot();

      FakeSocket.last.receive(frame);

      expect(live.getSnapshot()).toBe(before);
    });

    it('is replaced when it does not answer a ping', async () => {
      await open();
      const silent = FakeSocket.last;
      silent.answersPings = false;
      silent.open();

      await pass(25 * SECOND);
      expect(silent.sent).toEqual(['ping']);
      await pass(10 * SECOND);
      expect(FakeSocket.live).toEqual([]);
      await pass(2 * SECOND);

      expect(FakeSocket.live).toHaveLength(1);
    });

    it('stays as long as it answers', async () => {
      await open();
      FakeSocket.last.open();

      await pass(10 * MINUTE);

      expect(FakeSocket.last.sent.length).toBeGreaterThan(20);
      expect(FakeSocket.opened).toHaveLength(1);
    });

    it('comes back after longer and longer pauses, up to half a minute', async () => {
      await open();
      const pauses: number[] = [];
      for (let failure = 1; failure <= 6; failure += 1) {
        const closedAt = Date.now();
        FakeSocket.last.close();
        while (FakeSocket.opened.length === failure) await pass(SECOND);
        pauses.push((Date.now() - closedAt) / SECOND);
      }

      expect(pauses).toEqual([2, 4, 8, 16, 30, 30]);
    });

    it('leaves the payment to reads every five seconds while it is closed', async () => {
      await open();
      FakeSocket.last.open();
      await pass(0);
      fetchFn.mockClear();

      FakeSocket.last.close();
      for (let second = 0; second < 60; second += 1) {
        await pass(SECOND);
        if (FakeSocket.live.length > 0) FakeSocket.last.close();
      }

      expect(fetchFn).toHaveBeenCalledTimes(13);
    });
  });

  it('holds no socket and reads nothing while nobody can see the page', async () => {
    await open();
    FakeSocket.last.open();
    await pass(0);
    fetchFn.mockClear();

    setPageHidden(true);
    await pass(10 * MINUTE);

    expect(FakeSocket.live).toEqual([]);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('reads at once and connects again when the payer comes back', async () => {
    await open();
    setPageHidden(true);
    fetchFn.mockImplementation(() => answer.payment({ sequence: 2, status: 'seen' }));

    setPageHidden(false);
    await pass(0);

    expect(live.getSnapshot()).toMatchObject({ payment: { status: 'seen' } });
    expect(FakeSocket.live).toHaveLength(1);
  });

  it.each(['paid', 'overpaid', 'paid_late', 'paid_within_tolerance'])(
    'has no more news once the payment is "%s" and the money is with the recipient',
    async (status) => {
      await open();
      FakeSocket.last.open();
      announce({ sequence: 2, status, settlement_status: 'pending' });
      expect(FakeSocket.live).toHaveLength(1);

      announce({ sequence: 3, status, settlement_status: 'forwarded' });
      await pass(0);

      expect(FakeSocket.live).toEqual([]);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it('goes on after a part of the money was forwarded', async () => {
    await open();

    announce({ sequence: 2, status: 'partial', settlement_status: 'forwarded' });

    expect(FakeSocket.live).toHaveLength(1);
  });

  it('leaves no timer and no socket behind', async () => {
    await open();
    FakeSocket.last.open();
    await pass(0);

    leave();
    setPageHidden(true);
    setPageHidden(false);

    expect(FakeSocket.live).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
