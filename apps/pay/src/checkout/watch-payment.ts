import type { Payment } from '@zkpay/sdk';
import { isPayment, readPayment } from '../zkpay-api.ts';
import { repeatWhileVisible } from './while-visible.ts';

const ASK_EVERY_MS = 5_000;
const PING_EVERY_MS = 25_000;
const FIRST_PAUSE_MS = 1_000;
const LONGEST_PAUSE_MS = 30_000;

interface SocketEvents {
  readonly onOpen: (isReconnect: boolean) => void;
  readonly onMessage: (data: string) => void;
  readonly onClose: () => void;
}

/** Differs from page to page, so that they don't all return at once. */
function pauseAfter(failures: number): number {
  const pause = Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 2 ** failures);
  return Math.floor(pause * (0.8 + Math.random() * 0.4));
}

function keepSocketOpen(url: string, { onOpen, onMessage, onClose }: SocketEvents): () => void {
  let isStopped = false;
  let failures = 0;
  let socket: WebSocket | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let reconnect: ReturnType<typeof setTimeout> | undefined;

  const connect = (): void => {
    const current = new WebSocket(url);
    socket = current;
    current.addEventListener('open', () => {
      if (isStopped) {
        current.close();
        return;
      }
      ping = setInterval(() => {
        if (current.readyState === WebSocket.OPEN) current.send('ping');
      }, PING_EVERY_MS);
      onOpen(failures > 0);
      failures = 0;
    });
    current.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
      if (!isStopped && typeof data === 'string') onMessage(data);
    });
    current.addEventListener('close', () => {
      clearInterval(ping);
      if (isStopped) return;
      onClose();
      reconnect = setTimeout(connect, pauseAfter(failures));
      failures += 1;
    });
  };
  connect();

  return () => {
    isStopped = true;
    clearInterval(ping);
    clearTimeout(reconnect);
    socket?.close();
  };
}

function paymentIn(frame: string): Payment | undefined {
  try {
    const { payment } = JSON.parse(frame) as { readonly payment?: unknown };
    return isPayment(payment) ? payment : undefined;
  } catch {
    return undefined;
  }
}

export interface PaymentWatch {
  readonly id: string;
  readonly apiBaseUrl: string;
  readonly realtimeBaseUrl: string | null;
  readonly fetchFn: typeof fetch;
  readonly onPayment: (payment: Payment) => void;
}

export function watchPayment({ id, apiBaseUrl, realtimeBaseUrl, fetchFn, onPayment }: PaymentWatch): () => void {
  let isStopped = false;
  let etag: string | null = null;
  let stopAsking: (() => void) | undefined;

  const ask = async (): Promise<void> => {
    const answer = await readPayment(apiBaseUrl, id, { fetchFn, etag });
    if (isStopped || answer.kind !== 'payment') return;
    etag = answer.etag ?? etag;
    onPayment(answer.payment);
  };
  const startAsking = (): void => {
    stopAsking ??= repeatWhileVisible(() => void ask(), ASK_EVERY_MS);
  };

  if (realtimeBaseUrl === null) startAsking();
  const closeSocket =
    realtimeBaseUrl === null
      ? undefined
      : keepSocketOpen(
          `${realtimeBaseUrl.replace(/\/+$/, '').replace(/^http/i, 'ws')}/v2/payments/${encodeURIComponent(id)}/ws`,
          {
            onOpen: (isReconnect) => {
              stopAsking?.();
              stopAsking = undefined;
              if (isReconnect) void ask();
            },
            onMessage: (frame) => {
              const payment = paymentIn(frame);
              if (payment !== undefined) onPayment(payment);
            },
            onClose: startAsking,
          },
        );

  return () => {
    isStopped = true;
    stopAsking?.();
    closeSocket?.();
  };
}
