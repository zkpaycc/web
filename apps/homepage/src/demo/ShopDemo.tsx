import { openZkpayCheckout, type CheckoutMode } from '@zkpay/checkout';
import { isPaid } from '@zkpay/sdk';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button, buttonVariants } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CheckboxField } from '@zkpay/ui/components/checkbox-field';
import { ChoiceField } from '@zkpay/ui/components/choice-field';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { useState } from 'react';
import { ShopView } from './ShopView.tsx';
import { newReference, readReturn, returnUrl, saveOrder, type Order } from './orders.ts';
import { createOneTimePayment } from './payments.ts';
import { COIN, type Endpoints } from './settings.ts';
import { useAction } from './use-action.ts';
import { usePaymentNews } from './use-payment-news.ts';
import type { Wallet } from './use-wallet.tsx';

const ITEMS = [
  { name: 'Espresso beans', price: '5.00' },
  { name: 'Studio hoodie', price: '25.00' },
  { name: 'Compact keyboard', price: '75.00' },
] as const;

type ItemName = (typeof ITEMS)[number]['name'];

const CHECKOUT_MODES: readonly { readonly value: CheckoutMode; readonly label: string; readonly hint: string }[] = [
  { value: 'redirect', label: 'As a page', hint: 'The customer leaves the shop and comes back after paying.' },
  { value: 'popup', label: 'In a popup', hint: 'The shop stays open behind it. On a phone it opens as a page.' },
];

interface OrderCardProps {
  readonly order: Order;
  readonly isCancelled: boolean;
  readonly isConfirmed: boolean;
  readonly checkoutUrl: string;
  readonly onReset: () => void;
}

function describeOrder({ isCancelled, isConfirmed }: Pick<OrderCardProps, 'isCancelled' | 'isConfirmed'>) {
  if (isConfirmed) return { title: 'Thank you for your order', text: 'The payment is confirmed, so the shop can ship it.' };
  if (isCancelled) return { title: 'You left the checkout', text: 'It stays open, and you can still pay.' };
  return { title: 'Thank you for your order', text: 'The shop ships it when the payment is confirmed.' };
}

function OrderCard({ order, checkoutUrl, onReset, ...state }: OrderCardProps) {
  const { item, price, network, reference } = order;
  const { title, text } = describeOrder(state);
  const needsPayment = state.isCancelled && !state.isConfirmed;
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
  const [itemName, setItemName] = useState<ItemName>('Studio hoodie');
  const [mode, setMode] = useState<CheckoutMode>('redirect');
  const [returnsWhenSeen, setReturnsWhenSeen] = useState(true);
  const news = usePaymentNews(visit?.order.paymentId, endpoints);
  const { run, isRunning, error } = useAction();

  const checkoutUrlOf = (paymentId: string) => `${endpoints.payOrigin}/p/${paymentId}`;

  const buy = async (): Promise<void> => {
    const { price } = ITEMS.find(({ name }) => name === itemName) ?? ITEMS[0];
    const reference = newReference();
    const { origin } = window.location;
    const paymentId = await createOneTimePayment(
      endpoints.apiUrl,
      { network: wallet.network.id, destination: wallet.address, reference },
      {
        amount: price,
        returnUrl: returnUrl(origin, 'order', reference),
        cancelUrl: returnUrl(origin, 'cancelled', reference),
        returnsWhenSeen,
      },
    );
    const order = { reference, paymentId, item: itemName, price, network: wallet.network.name };
    saveOrder(order);
    if (mode === 'popup') setVisit({ order, isCancelled: false });
    openZkpayCheckout({
      checkoutUrl: checkoutUrlOf(paymentId),
      mode,
      onCancel: () => {
        setVisit({ order, isCancelled: true });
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
                run(buy);
              }}
            >
              Pay with zkpay
            </Button>
          </CardContent>
        </Card>
      ) : (
        <OrderCard
          {...visit}
          isConfirmed={news.payment !== undefined && isPaid(news.payment)}
          checkoutUrl={checkoutUrlOf(visit.order.paymentId)} onReset={reset} />
      )}
      <ShopView paymentId={visit?.order.paymentId} news={news} empty="No order yet." />
    </>
  );
}
