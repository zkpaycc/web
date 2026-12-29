import { watchZkpayPayment } from '@zkpay/checkout';
import { formatAssetAmount, type Payment, type PaymentTransfer } from '@zkpay/sdk';
import { useEffect, useState } from 'react';
import { COIN, type Endpoints } from './settings.ts';

interface NewsItem {
  readonly time: string;
  readonly text: string;
}

export interface PaymentNews {
  readonly payment: Payment | undefined;
  readonly items: readonly NewsItem[];
}

function describeTransfer({ amount, network, match, status }: PaymentTransfer): string {
  const paid = match === 'expected' ? `${formatAssetAmount(amount, network, COIN)} ${COIN}` : 'Another coin';
  return `${paid} ${status === 'detected' ? 'seen' : status}`;
}

export function usePaymentNews(
  paymentId: string | undefined,
  { apiUrl, realtimeUrl }: Pick<Endpoints, 'apiUrl' | 'realtimeUrl'>,
): PaymentNews {
  const [payment, setPayment] = useState<Payment>();
  const [items, setItems] = useState<readonly NewsItem[]>([]);

  useEffect(() => {
    if (paymentId === undefined) return;
    const add = (text: string) => {
      const item = { time: new Date().toLocaleTimeString(), text };
      setItems((earlier) => [item, ...earlier]);
    };
    add('Payment created');
    const stop = watchZkpayPayment({
      paymentId,
      apiBaseUrl: apiUrl,
      realtimeBaseUrl: realtimeUrl,
      onUpdate: setPayment,
      onTransfer: (transfer) => {
        add(describeTransfer(transfer));
      },
    });
    return () => {
      stop();
      setPayment(undefined);
      setItems([]);
    };
  }, [paymentId, apiUrl, realtimeUrl]);

  return { payment, items };
}
