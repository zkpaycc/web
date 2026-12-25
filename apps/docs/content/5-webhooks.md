# Webhooks

zkpay posts a signed event to your server when something happens to a payment. Register an endpoint in the [dashboard](https://app.zkpay.cc) under Webhooks. Without an account, pass `webhookUrl` to `createPayment` instead.

## Handle an event

Anyone can create a payment to your wallet, and zkpay signs the webhooks for that one too. A valid signature is not enough, so `isMyPayment` has to say whether you saved that payment id when you created the payment. It must return exactly `true`. Anything else is refused, so return `rows.length > 0` and not `rows`.

`expectedMerchantId` is your account id. Copy it from Webhooks in the dashboard into `ZKPAY_MERCHANT_ID` before you add the endpoint. zkpay sends a `webhook.ping` when you add one, and if the id is missing or empty, verification throws `merchant_mismatch`, your server does not answer 2xx, and the endpoint is not saved. `destination.changed` needs it too. Leave the option out if you only use `webhookUrl` without an account.

This works in Next.js, Hono, Cloudflare Workers and anything else with a standard `Request`:

```ts
import { WebhookVerificationError, createZkpay, isPaid } from '@zkpay/sdk';

interface Payments {
  has(paymentId: string): Promise<boolean>;
  /** Ships the order of this payment, and does nothing if it was shipped before. */
  shipOnce(paymentId: string): Promise<void>;
}

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function handleWebhook(request: Request, payments: Payments): Promise<Response> {
  try {
    const { event } = await zkpay.verifyWebhook(await request.text(), request.headers, {
      isMyPayment: (id) => payments.has(id),
      expectedMerchantId: process.env['ZKPAY_MERCHANT_ID'] ?? '',
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
      await payments.shipOnce(payment.id);
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return new Response(null, { status: 400 });
    throw error;
  }
}
```

In Express, use `express.raw`, because `express.json` changes the body:

```ts
import { WebhookVerificationError, createZkpay, isPaid } from '@zkpay/sdk';
import express from 'express';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});
const myPayments = new Map<string, 'waiting' | 'paid'>();
const app = express();

app.post('/webhooks/zkpay', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const { event } = await zkpay.verifyWebhook(req.body, req.headers, {
      isMyPayment: (id) => myPayments.has(id),
      expectedMerchantId: process.env['ZKPAY_MERCHANT_ID'] ?? '',
    });
    const { payment } = event.data;
    if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
      myPayments.set(payment.id, 'paid');
    }
    res.sendStatus(204);
  } catch (error) {
    if (!(error instanceof WebhookVerificationError)) throw error;
    res.sendStatus(400);
  }
});
```

The `Map` stands in for your database. Setting `paid` twice changes nothing, and shipping must work the same way: once for each payment id.

- Both samples answer 400 to a payment you did not save, so zkpay sends the event again later. That helps when it arrives before your own database write.
- Payments you create in the dashboard reach the same endpoint, so save their ids too. An endpoint that answers nothing but errors for 7 days is turned off, and the Webhooks page in the dashboard shows it.
- Pass the raw body. Parsing it and turning it back into text changes the bytes and breaks the signature.
- `webhookId` stays the same when an event is sent again. Store it and skip the ones you have seen.
- Events can arrive out of order, so a `payment.confirmed` that is sent again can come after `payment.forwarded`. Always handle `payment.confirmed`, however late it is. Use `payment.sequence`, which goes up with each change, only to keep a status you display from going backwards.
- Answer 2xx only after your database has committed.
- Check the event type as well as `isPaid`. `payment.seen` and `payment.partial` are signed too, and other events about a paid payment, such as `payment.forwarded`, come later.
- For a payment that can be paid many times (no amount, or kind `reusable` or `per_customer`), `isPaid` is always false. Add up `event.data.transfer` on each `payment.confirmed` instead, once for each `webhookId`.

## Events

| Type | When |
| --- | --- |
| `payment.seen` | The first transfer was detected but is not [confirmed](/glossary). Good for a status message, never for shipping |
| `payment.confirmed` | The payment is paid and confirmed. A payment that can be paid many times sends one for each confirmed transfer |
| `payment.partial` | A confirmed transfer left the payment short. Not sent while the total is below the [minimum](/amounts) for the coin |
| `payment.overpaid` | More than the asked amount arrived |
| `payment.forwarded` | The money reached your destination |
| `payment.deferred` | The money could not be forwarded. It is still at the payment address |
| `payment.wrong_network` | The money arrived on another network |
| `payment.wrong_asset` | Another coin from [the list](/amounts) arrived. A token that is not on it sends no event |
| `destination.changed` | The owner wallet added, changed or retired a destination |
| `webhook.ping` | An endpoint test |

The [API reference](/api) has the full body of each. New types can be added, so answer 2xx to one you do not know.

## Retries

Anything but a 2xx within 10 seconds counts as a failure, redirects included. zkpay tries again after 30 seconds, then doubles the wait up to 6 hours, and gives up after 72 hours. You can resend an event from the dashboard.

## Without the SDK

Each request has three headers:

```text
webhook-id: evt_01KDSYWEJRNZNVM0JSY01JJQXD
webhook-timestamp: 1767176551
webhook-signature: eip712v1,<signer address>,<65-byte signature>
```

The signature is EIP-712 typed data. The domain has only `name: "zkpay-webhook"` and `version: "1"`. The type is `Webhook(string id,uint64 timestamp,bytes32 bodyHash)`, where `bodyHash` is the keccak256 of the raw body.

1. Refuse a timestamp more than 300 seconds away from now.
2. Recover the signer from the signature and compare it with the address you pinned. Never trust the address in the header. The live signers are in [`registry/data/webhook-signers.json`](https://github.com/zkpaycc/spec/blob/main/registry/data/webhook-signers.json).
3. Check that the `id` in the body equals `webhook-id`, and that the payment id is yours.

`webhook-signature` can hold several entries separated by spaces while a key is being replaced. Accept the request if one of them passes. The [test vectors](https://github.com/zkpaycc/spec/tree/main/vectors/webhooks) let you check your code.
