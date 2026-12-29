import { watchZkpayPayment } from '@zkpay/checkout';
import { formatAssetAmount, type Payment, type PaymentTransfer } from '@zkpay/sdk';
import { useEffect, useState } from 'react';
import { COIN, type Endpoints } from './settings.ts';

export interface NewsItem {
  readonly time: string;
  readonly text: string;
}

export interface PaymentNews {
  readonly payment: Payment | undefined;
  readonly items: readonly NewsItem[];
}

const NOTHING_YET: PaymentNews = { payment: undefined, items: [] };

function describeTransfer({ amount, network, match, status }: PaymentTransfer): string {
  const paid = match === 'expected' ? `${formatAssetAmount(amount, network, COIN)} ${COIN}` : 'Another coin';
  return `${paid} ${status === 'detected' ? 'seen' : status}`;
}

export function usePaymentNews(
  paymentId: string | undefined,
  { apiUrl, realtimeUrl }: Pick<Endpoints, 'apiUrl' | 'realtimeUrl'>,
): PaymentNews {
  const [news, setNews] = useState(NOTHING_YET);

  useEffect(() => {
    if (paymentId === undefined) return;
    const add = (text: string) => {
      const item = { time: new Date().toLocaleTimeString(), text };
      setNews(({ payment, items }) => ({ payment, items: [item, ...items] }));
    };
    add('Payment created');
    const stop = watchZkpayPayment({
      paymentId,
      apiBaseUrl: apiUrl,
      realtimeBaseUrl: realtimeUrl,
      onUpdate: (payment) => {
        setNews(({ items }) => ({ payment, items }));
      },
      onTransfer: (transfer) => {
        add(describeTransfer(transfer));
      },
    });
    return () => {
      stop();
      setNews(NOTHING_YET);
    };
  }, [paymentId, apiUrl, realtimeUrl]);

  return news;
}
