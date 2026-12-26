import { isPaid } from '@zkpay/sdk';
import { isForwarded } from '../payment-progress.ts';
import { createStore, createWritableStore, type Store, type StoreControls } from '../store.ts';
import { answerInTime, backoff } from '../timer.ts';
import { repeatWhileVisible, type Repetition } from '../while-visible.ts';
import { isPayment, readPayment, type PaymentAnswer, type ZkpayPayment } from '../zkpay-api.ts';
import { openLiveSocket } from './live-socket.ts';

const READ_EVERY_MS = 5_000;
const READ_EVERY_WITH_SOCKET_MS = 60_000;
const FIRST_PAUSE_MS = 10_000;
const LONGEST_PAUSE_MS = 60_000;
const FAILURES_UNTIL_OUTDATED = 3;

interface KnownPayment {
  readonly kind: 'payment';
  readonly payment: ZkpayPayment;
  /** zkpay has not answered for a while, so there can be news that this page doesn't know. */
  readonly isOutdated: boolean;
}

/** `off` without a zkpay to ask, `silent` when it doesn't answer in the first seconds, or only with errors. */
export type LivePayment = { readonly kind: 'off' | 'asking' | 'silent' | 'not_registered' } | KnownPayment;

export interface LivePaymentStore extends Store<LivePayment> {
  /** Asks at once, unless zkpay wants to be left alone for now. */
  readonly refresh: () => void;
}

export interface LivePaymentSource {
  readonly id: string;
  readonly apiBaseUrl: string | null;
  readonly realtimeBaseUrl: string | null;
  readonly fetchFn: typeof fetch;
}

export function createLivePayment({ id, apiBaseUrl, realtimeBaseUrl, fetchFn }: LivePaymentSource): LivePaymentStore {
  if (!apiBaseUrl) return { ...createWritableStore<LivePayment>({ kind: 'off' }), refresh: () => undefined };

  const zkpay: Zkpay = {
    read: (left) => readPayment({ apiBaseUrl, fetchFn }, id, left),
    socketUrl: realtimeBaseUrl ? socketUrlOf(realtimeBaseUrl, id) : undefined,
  };
  let reads: Repetition | undefined;
  const store = createStore<LivePayment>({ kind: 'asking' }, (controls) => {
    reads = follow(zkpay, controls);
    return reads.stop;
  });
  return { ...store, refresh: () => reads?.runNow() };
}

interface Zkpay {
  readonly read: (left: AbortSignal) => Promise<PaymentAnswer>;
  readonly socketUrl: string | undefined;
}

/** Reads the payment again and again, and seldom while a socket brings the news. Ends when there can be none. */
function follow({ read, socketUrl }: Zkpay, { get, set, fail }: StoreControls<LivePayment>): Repetition {
  let failures = 0;
  let noReadBefore = 0;
  let closeSocket: (() => void) | undefined;
  let isSocketOpen = false;

  const hangUp = (): void => {
    closeSocket?.();
    closeSocket = undefined;
    isSocketOpen = false;
  };

  const show = (live: LivePayment): void => {
    set(live);
    if (canChange(live)) connect();
    else stop();
  };

  const connect = (): void => {
    if (socketUrl === undefined || closeSocket !== undefined || document.hidden || get().kind !== 'payment') return;
    closeSocket = openLiveSocket(socketUrl, {
      onOpenChange: (isOpen) => {
        isSocketOpen = isOpen;
        reads.runNow();
      },
      onMessage: (text) => {
        const payment = paymentIn(text);
        if (payment !== undefined) show(afterNews(get(), payment));
      },
    });
  };

  const onAnswer = (answer: PaymentAnswer | undefined): void => {
    if (answer === undefined) {
      if (get().kind === 'asking') set({ kind: 'silent' });
      return;
    }
    failures = answer.kind === 'payment' ? 0 : failures + 1;
    if (answer.kind === 'failed' && answer.retryAfterMs !== undefined) noReadBefore = Date.now() + answer.retryAfterMs;
    show(afterAnswer(get(), answer, failures));
  };

  const reads = repeatWhileVisible(async (stopped) => {
    const rest = noReadBefore - Date.now();
    if (rest > 0) return rest;
    await answerInTime(read(stopped), stopped, onAnswer);
    if (failures > 0) return backoff(FIRST_PAUSE_MS, LONGEST_PAUSE_MS, failures - 1);
    return isSocketOpen ? READ_EVERY_WITH_SOCKET_MS : READ_EVERY_MS;
  }, fail);

  const onVisibilityChange = (): void => {
    if (document.hidden) hangUp();
  };
  document.addEventListener('visibilitychange', onVisibilityChange);

  const stop = (): void => {
    reads.stop();
    hangUp();
    document.removeEventListener('visibilitychange', onVisibilityChange);
  };
  return { runNow: reads.runNow, stop };
}

/** A payment that zkpay once knew stays on the page, whatever comes after it. */
function afterAnswer(live: LivePayment, answer: PaymentAnswer, failures: number): LivePayment {
  if (answer.kind === 'payment') return afterNews(live, answer.payment);
  if (live.kind === 'payment') return { ...live, isOutdated: failures >= FAILURES_UNTIL_OUTDATED };
  return { kind: answer.kind === 'not_registered' ? 'not_registered' : 'silent' };
}

/** News can overtake each other. Two with the same number differ in what doesn't count as a change of the payment. */
function afterNews(live: LivePayment, payment: ZkpayPayment): KnownPayment {
  const isOlder = live.kind === 'payment' && payment.sequence < live.payment.sequence;
  return { kind: 'payment', payment: isOlder ? live.payment : payment, isOutdated: false };
}

function canChange(live: LivePayment): boolean {
  if (live.kind === 'payment') return !(isPaid(live.payment) && isForwarded(live.payment));
  return live.kind !== 'not_registered';
}

function paymentIn(text: string): ZkpayPayment | undefined {
  try {
    const { payment } = JSON.parse(text) as { readonly payment?: unknown };
    return isPayment(payment) ? payment : undefined;
  } catch {
    return undefined;
  }
}

function socketUrlOf(realtimeBaseUrl: string, id: string): string {
  const base = realtimeBaseUrl.replace(/\/+$/, '').replace(/^http/i, 'ws');
  return `${base}/v2/payments/${encodeURIComponent(id)}/ws`;
}
