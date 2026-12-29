import { openZkpayCheckout, type CheckoutMode } from '@zkpay/checkout';
import type { Payment } from '@zkpay/sdk';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { useState } from 'react';
import { ActionButton } from './ActionButton.tsx';
import { ShopView } from './ShopView.tsx';
import { describeOrder, newReference, readReturn, returnUrls, saveOrder, type Visit } from './orders.ts';
import { createOneTimePayment } from './payments.ts';
import { COIN, type Endpoints } from './settings.ts';
import { usePaymentNews } from './use-payment-news.ts';
import type { Wallet } from './use-wallet.tsx';

const ITEMS = [
  { name: 'Espresso beans', price: '5.00' },
  { name: 'Coffee mug', price: '12.00' },
  { name: 'Studio hoodie', price: '19.00' },
] as const;

type ItemName = (typeof ITEMS)[number]['name'];

const CHECKOUT_MODES = [
  { value: 'redirect', label: 'As a page', hint: 'The customer leaves the shop and comes back after paying.' },
  { value: 'popup', label: 'In a popup', hint: 'The shop stays open behind it. On a phone it opens as a page.' },
] as const;

interface OrderCardProps extends Visit {
  readonly payment: Payment | undefined;
  readonly checkoutUrl: string;
  readonly onReset: () => void;
}

function OrderCard({ order, stage, payment, checkoutUrl, onReset }: OrderCardProps) {
  const { item, price, network, reference } = order;
  const { title, text, needsPayment } = describeOrder(stage, payment);
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{text}</CardDescription>
      </CardHeader>
      <CardContent className="gap-6">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Order</dt>
          <dd>{reference}</dd>
          <dt className="text-muted-foreground">Item</dt>
          <dd>{item}</dd>
          <dt className="text-muted-foreground">Price</dt>
          <dd className="tabular-nums">
            {price} {COIN} on {network}
          </dd>
        </dl>
        <div className="flex flex-wrap gap-3">
          <a href={checkoutUrl} className={buttonVariants({ variant: needsPayment ? 'default' : 'outline' })}>
            Open the checkout
          </a>
          <Button type="button" variant={needsPayment ? 'outline' : 'default'} onClick={onReset}>
            Buy something else
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

interface ShopDemoProps {
  readonly endpoints: Endpoints;
  readonly wallet: Wallet;
}

export function ShopDemo({ endpoints, wallet }: ShopDemoProps) {
  const [visit, setVisit] = useState(() => readReturn(window.location.search));
  const [itemName, setItemName] = useState<ItemName>('Espresso beans');
  const [mode, setMode] = useState<CheckoutMode>('redirect');
  const [returnsWhenSeen, setReturnsWhenSeen] = useState(true);
  const news = usePaymentNews(visit?.order.paymentId, endpoints);

  const checkoutUrlOf = (paymentId: string) => `${endpoints.payOrigin}/p/${paymentId}`;

  const buy = async (): Promise<void> => {
    const { price } = ITEMS.find(({ name }) => name === itemName) ?? ITEMS[0];
    const reference = newReference();
    const paymentId = await createOneTimePayment(
      endpoints.apiUrl,
      { network: wallet.network.caip2, destination: wallet.address, reference },
      { amount: price, ...returnUrls(window.location.origin, reference), returnsWhenSeen },
    );
    const order = { reference, paymentId, item: itemName, price, network: wallet.network.name };
    saveOrder(order);
    if (mode === 'popup') setVisit({ order, stage: 'paying' });
    const hasPaid = (): void => {
      setVisit({ order, stage: 'returned' });
    };
    openZkpayCheckout({
      checkoutUrl: checkoutUrlOf(paymentId),
      mode,
      onSeen: hasPaid,
      onPaid: hasPaid,
      onClose: () => {
        setVisit((now) => (now?.stage === 'paying' ? { order, stage: 'left' } : now));
      },
    });
  };

  const reset = (): void => {
    setVisit(undefined);
    window.history.replaceState(null, '', window.location.pathname);
  };

  return (
    <>
      {visit === undefined ? (
        <Card>
          <CardHeader>
            <CardTitle>The shop</CardTitle>
            <CardDescription>Choose something. The real zkpay checkout opens, and you pay with test coins.</CardDescription>
          </CardHeader>
          <CardContent className="gap-6">
            <ChoiceField
              label="Your order"
              value={itemName}
              choices={ITEMS.map(({ name, price }) => ({ value: name, label: name, hint: `${price} ${COIN}` }))}
              onValueChange={setItemName}
            />
            {wallet.networkField}
            <Disclosure title="Options" className="border-y">
              <div className="flex flex-col gap-6 pb-3 text-foreground">
                {wallet.addressField}
                <ChoiceField label="The checkout opens" value={mode} choices={CHECKOUT_MODES} onValueChange={setMode} />
                <CheckboxField
                  label="Fast Return"
                  hint="The customer can go back to the shop as soon as the payment is seen, before it is confirmed."
                  checked={returnsWhenSeen}
                  onCheckedChange={setReturnsWhenSeen}
                />
              </div>
            </Disclosure>
            <ActionButton onAction={buy}>Pay with zkpay</ActionButton>
          </CardContent>
        </Card>
      ) : (
        <OrderCard
          {...visit}
          payment={news.payment}
          checkoutUrl={checkoutUrlOf(visit.order.paymentId)}
          onReset={reset}
        />
      )}
      <ShopView paymentId={visit?.order.paymentId} news={news} emptyText="No order yet." />
    </>
  );
}
