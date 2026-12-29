import { registerZkpayElements } from '@zkpay/checkout/elements';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { SelectField } from '@zkpay/ui/components/select-field';
import { createElement, useState } from 'react';
import { ShopView } from './ShopView.tsx';
import { createChannel } from './payments.ts';
import type { Endpoints } from './settings.ts';
import { useAction } from './use-action.ts';
import { usePaymentNews } from './use-payment-news.ts';
import type { Wallet } from './use-wallet.tsx';

const CUSTOMERS = ['Alice', 'Bob', 'Carol'] as const;

type Customer = (typeof CUSTOMERS)[number];

interface Channel {
  readonly paymentId: string;
  readonly destination: string;
}

interface ChannelDemoProps {
  readonly endpoints: Endpoints;
  readonly wallet: Wallet;
}

export function ChannelDemo({ endpoints, wallet }: ChannelDemoProps) {
  const [customer, setCustomer] = useState<Customer>('Alice');
  const [channel, setChannel] = useState<Channel>();
  const news = usePaymentNews(channel?.paymentId, endpoints);
  const { run, isRunning, error } = useAction();

  const open = async (): Promise<void> => {
    registerZkpayElements();
    const { network, address: destination } = wallet;
    const reference = `customer:${customer.toLowerCase()}`;
    const paymentId = await createChannel(endpoints.apiUrl, { network: network.id, destination, reference });
    setChannel({ paymentId, destination });
  };

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{channel === undefined ? 'An app with customer balances' : `${customer}'s address`}</CardTitle>
          <CardDescription>
            {channel === undefined
              ? 'Each customer gets one address and can pay to it again and again, any amount.'
              : 'Send any amount to it, as often as you like.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="gap-6">
          {channel === undefined ? (
            <>
              <SelectField
                label="Customer"
                value={customer}
                options={CUSTOMERS.map((name) => ({ value: name, label: name }))}
                onValueChange={setCustomer}
              />
              {wallet.networkField}
              {wallet.addressField}
              {error === undefined ? null : (
                <Alert role="alert" variant="destructive">
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
              <Button
                type="button"
                size="lg"
                busy={isRunning}
                onClick={() => {
                  run(open);
                }}
              >
                Create the address
              </Button>
            </>
          ) : (
            <>
              {createElement('zkpay-channel', {
                'payment-id': channel.paymentId,
                'expected-destination': channel.destination,
                'api-base-url': endpoints.apiUrl,
                'realtime-base-url': endpoints.realtimeUrl,
                'pay-origin': endpoints.payOrigin,
              })}
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setChannel(undefined);
                }}
              >
                Choose another customer
              </Button>
            </>
          )}
        </CardContent>
      </Card>
      <ShopView paymentId={channel?.paymentId} news={news} empty="No address yet." />
    </>
  );
}
