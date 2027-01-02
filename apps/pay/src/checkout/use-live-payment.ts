import { isPaid, watchZkpayPayment } from '@zkpay/checkout';
import type { Payment } from '@zkpay/sdk';
import { useCallback, useEffect, useState } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { readReceivedBalance, sumOf, type VerifiedPayment } from '../pipeline.ts';
import { isForwarded } from '../payment-progress.ts';
import { readPayment } from '../zkpay-api.ts';
import { repeatWhileVisible } from './while-visible.ts';

const READ_BALANCE_EVERY_MS = 15_000;
const SENDING_SAFETY_POLL_MS = 3_000;

const DISABLED_WEBSOCKET = function DisabledWebSocket() {
  return {
    addEventListener: () => undefined,
    close: () => undefined,
    send: () => undefined,
  };
} as unknown as typeof WebSocket;

export interface LivePayment {
  readonly payment: Payment | null;
  readonly highestBalance: bigint;
}

export interface LivePaymentOptions {
  readonly isSending?: boolean | undefined;
  readonly refreshNonce?: number | undefined;
}

function newerOf(known: Payment | undefined, answer: Payment): Payment {
  return known !== undefined && known.sequence > answer.sequence ? known : answer;
}

export function useLivePayment(
  verified: VerifiedPayment | undefined,
  { isSending = false, refreshNonce = 0 }: LivePaymentOptions = {},
): LivePayment {
  const { apiBaseUrl, realtimeBaseUrl, fetchFn } = usePayEnvironment();
  const [news, setNews] = useState<Payment>();
  const [highestSeen, setHighestSeen] = useState(0n);

  const payment = news ?? verified?.apiPayment ?? null;
  const checkedBalance = sumOf(verified?.balances ?? []) + (verified?.historicalSweptTotal ?? 0n);
  const highestBalance = checkedBalance > highestSeen ? checkedBalance : highestSeen;
  if (highestBalance !== highestSeen) setHighestSeen(highestBalance);

  const takeNews = useCallback((answer: Payment): void => {
    setNews((known) => newerOf(known, answer));
  }, []);

  const id = verified?.id;
  const canAskZkpay = payment !== null || verified?.apiDegraded === true;
  const isOver = payment !== null && isPaid(payment) && isForwarded(payment);
  useEffect(() => {
    if (id === undefined || !apiBaseUrl || !canAskZkpay || isOver) return undefined;
    return watchZkpayPayment({
      paymentId: id,
      apiBaseUrl,
      ...(realtimeBaseUrl === null ? { WebSocketCtor: DISABLED_WEBSOCKET } : { realtimeBaseUrl }),
      fetchFn,
      onUpdate: (updated) => {
        takeNews(updated as Payment);
      },
    });
  }, [id, apiBaseUrl, realtimeBaseUrl, fetchFn, canAskZkpay, isOver, takeNews]);

  useEffect(() => {
    if (id === undefined || !apiBaseUrl || !canAskZkpay || isOver) return undefined;
    if (!isSending && refreshNonce === 0) return undefined;
    let active = true;
    const refresh = async (): Promise<void> => {
      const answer = await readPayment(apiBaseUrl, id, { fetchFn });
      if (active && answer.kind === 'payment') takeNews(answer.payment);
    };
    if (refreshNonce > 0) void refresh();
    if (!isSending) {
      return () => {
        active = false;
      };
    }
    const stop = repeatWhileVisible(() => void refresh(), SENDING_SAFETY_POLL_MS);
    return () => {
      active = false;
      stop();
    };
  }, [id, apiBaseUrl, fetchFn, canAskZkpay, isOver, isSending, refreshNonce, takeNews]);

  const isUnknownToZkpay = payment === null;
  useEffect(() => {
    if (verified === undefined || !isUnknownToZkpay) return undefined;
    let isWanted = true;
    const stop = repeatWhileVisible(() => {
      void readReceivedBalance(verified, fetchFn).then((balance) => {
        if (isWanted && balance !== undefined) setHighestSeen((highest) => (balance > highest ? balance : highest));
      });
    }, READ_BALANCE_EVERY_MS);
    return () => {
      isWanted = false;
      stop();
    };
  }, [verified, isUnknownToZkpay, fetchFn]);

  return { payment, highestBalance };
}
