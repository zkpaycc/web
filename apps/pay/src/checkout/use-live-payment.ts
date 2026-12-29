import { isPaid, type Payment } from '@zkpay/sdk';
import { useEffect, useState } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { readReceivedBalance, sumOf, type VerifiedPayment } from '../pipeline.ts';
import { isForwarded } from '../payment-progress.ts';
import { readPayment } from '../zkpay-api.ts';
import { watchPayment } from './watch-payment.ts';
import { repeatWhileVisible } from './while-visible.ts';

const READ_BALANCE_EVERY_MS = 15_000;
const SENDING_SAFETY_POLL_MS = 3_000;

export interface LivePayment {
  readonly payment: Payment | null;
  readonly highestBalance: bigint;
}

export interface LivePaymentOptions {
  readonly isSending?: boolean | undefined;
  readonly refreshNonce?: number | undefined;
}

export function useLivePayment(
  verified: VerifiedPayment | undefined,
  { isSending = false, refreshNonce = 0 }: LivePaymentOptions = {},
): LivePayment {
  const { apiBaseUrl, realtimeBaseUrl, fetchFn } = usePayEnvironment();
  const [news, setNews] = useState<Payment>();
  const [highestSeen, setHighestSeen] = useState(0n);

  const payment = news ?? verified?.apiPayment ?? null;
  const checkedBalance = sumOf(verified?.balances ?? []);
  const highestBalance = checkedBalance > highestSeen ? checkedBalance : highestSeen;
  if (highestBalance !== highestSeen) setHighestSeen(highestBalance);

  const id = verified?.id;
  const canAskZkpay = payment !== null || verified?.apiDegraded === true;
  const isOver = payment !== null && isPaid(payment) && isForwarded(payment);
  useEffect(() => {
    if (id === undefined || !apiBaseUrl || !canAskZkpay || isOver) return undefined;
    return watchPayment({ id, apiBaseUrl, realtimeBaseUrl, fetchFn, onPayment: setNews });
  }, [id, apiBaseUrl, realtimeBaseUrl, fetchFn, canAskZkpay, isOver]);

  useEffect(() => {
    if (id === undefined || !apiBaseUrl || !canAskZkpay || isOver) return undefined;
    if (!isSending && refreshNonce === 0) return undefined;
    let active = true;
    const refresh = async (): Promise<void> => {
      const answer = await readPayment(apiBaseUrl, id, { fetchFn });
      if (active && answer.kind === 'payment') {
        setNews((prev) =>
          prev === undefined || answer.payment.sequence >= prev.sequence ? answer.payment : prev,
        );
      }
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
  }, [id, apiBaseUrl, fetchFn, canAskZkpay, isOver, isSending, refreshNonce]);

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
