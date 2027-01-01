import { watchZkpayPayment } from '@zkpay/checkout';
import { formatAssetAmount, type PayerPayment, type PaymentTransfer } from '@zkpay/sdk';
import { useEffect, useState } from 'react';
import { COIN, type Endpoints } from './settings.ts';

interface NewsItem {
  readonly time: string;
  readonly text: string;
}

export interface PaymentNews {
  readonly payment: PayerPayment | undefined;
  readonly items: readonly NewsItem[];
}

function describeMoney({ amount, network, match }: PaymentTransfer): string {
  if (match === 'expected') return `${formatAssetAmount(amount, network, COIN)} ${COIN}`;
  return match === 'wrong_network' ? 'Money on another network' : 'Another coin';
}

function describeTransfer(transfer: PaymentTransfer): string {
  return `${describeMoney(transfer)} ${transfer.status === 'detected' ? 'seen' : transfer.status}`;
}

export function usePaymentNews(
  paymentId: string | undefined,
  { apiUrl, realtimeUrl }: Pick<Endpoints, 'apiUrl' | 'realtimeUrl'>,
): PaymentNews {
  const [payment, setPayment] = useState<PayerPayment>();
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
