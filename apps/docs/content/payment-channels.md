# Take repeated deposits

A payment channel is one address for one customer that they can pay as often as they like, with any amount. Use it for account top-ups, exchange deposits, tips and donations.

| What | One-time payment | Payment channel |
| --- | --- | --- |
| `kind` | `single` | `per_customer` |
| Amount | Fixed | Any |
| Can be paid | Once | Again and again |
| Finished when | The amount is confirmed | Never |
| You credit | The order | Each confirmed transfer |

No memo or tag is needed. The address alone says which customer paid.

## Get the channel of a customer

Ask for it by your own customer id, on your server and with an API key. The first call creates the channel. Every later call returns the same one:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "network": "base-sepolia",
    "asset": "USDC",
    "kind": "per_customer",
    "reference_id": "customer:alice",
    "reuse_channel": true
  }'
```

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env.ZKPAY_API_KEY!,
});

export async function getDepositAddress(customerId: string) {
  const { payment, depositAddress, checkoutUrl } = await zkpay.getOrCreateChannel({
    network: 'base-sepolia',
    asset: 'USDC',
    referenceId: `customer:${customerId}`,
    // Optional: replaces your dashboard webhook endpoints for this channel only.
    // webhookUrl: 'https://shop.example/webhooks/zkpay',
  });
  return { paymentId: payment.id, depositAddress, checkoutUrl };
}
```

Save the payment id with the customer, as you do with an order.

A channel is for one coin on one network. To accept more, create one channel for each. If you change your [destination](/destinations) for that network later, the next call creates a new channel to the new wallet, and the old address keeps paying the old one.

## Show the address

Send your customer to `checkoutUrl`, or show the channel on your own page:

```html
{{CHECKOUT_BROWSER_SCRIPT}}

<zkpay-channel
  payment-id="zkpay1..."
  expected-destination="0x1111111111111111111111111111111111111111"
></zkpay-channel>
```

The element computes the address in the browser, checks that it pays `expected-destination`, and shows it with a QR code and the latest deposits. If the id pays another wallet, it shows no address.

If your page has a Content Security Policy, allow `https://api.zkpay.cc` and `wss://rt.zkpay.cc` in `connect-src`. When the API can't be reached, the element sends the event `zkpay-error` with a `TransportError` in `event.detail.error`. The address stays, and the element tries again by itself.

For several networks, pass a list in `channels` instead: `[{ "label": "Base", "paymentId": "zkpay1...", "expectedDestination": "0x..." }]`.

## Credit each deposit

A channel is never "paid", so `isPaid` is always false for it. Handle the transfer in each event instead:

| Event | What to do |
| --- | --- |
| `payment.seen` | Show the deposit as pending |
| `payment.confirmed` | Credit `data.transfer.amount` once for each `webhook-id` |
| `payment.dropped` | Remove the pending deposit. The network undid it |

```ts
import { WebhookVerificationError, createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay();

interface Accounts {
  hasChannel(paymentId: string): Promise<boolean>;
  creditOnce(deposit: { webhookId: string; paymentId: string; amount: string }): Promise<void>;
}

export async function handleDeposit(request: Request, accounts: Accounts): Promise<Response> {
  try {
    const { event, webhookId } = await zkpay.verifyWebhook(await request.text(), request.headers, {
      isMyPayment: (id) => accounts.hasChannel(id),
      expectedMerchantId: process.env.ZKPAY_MERCHANT_ID!,
    });
    const { payment, transfer } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && transfer !== undefined) {
      await accounts.creditOnce({ webhookId, paymentId: payment.id, amount: transfer.amount });
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return new Response(null, { status: 400 });
    throw error;
  }
}
```

The amount is in the smallest unit of the coin. [Webhooks](/webhooks) covers the rest of the endpoint.

> Small deposits wait at the address until enough has arrived to be [worth forwarding](/amounts#minimum-amounts). They are confirmed and you get the event, but the money reaches your wallet later.
