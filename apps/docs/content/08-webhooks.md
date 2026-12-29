# Webhooks

zkpay posts a signed event to your server when something happens to a payment. Register an endpoint in the [dashboard](https://app.zkpay.cc) under Webhooks. Without an account, pass `webhookUrl` to `createPayment` instead.

## Handle an event

Anyone can create a payment to your wallet, and zkpay signs the webhooks for that one too. A valid signature is not enough, so `isMyPayment` has to say whether you saved that payment id when you created the payment. It must return exactly `true`.

`expectedMerchantId` is your account id. Copy it from Webhooks in the dashboard into `ZKPAY_MERCHANT_ID` before you add the endpoint.

```ts
import { WebhookVerificationError, createZkpay, isPaid } from '@zkpay/sdk';

interface Payments {
  has(paymentId: string): Promise<boolean>;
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

In Express, use `express.raw`, because `express.json` changes the body bytes and breaks the signature:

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

- Fast Return never weakens webhook guarantees: `payment.seen` is only for live UI feedback. Always wait for `payment.confirmed` before irreversible fulfillment or crediting spendable balance.
- `webhookId` stays the same when an event is sent again. Store it and skip duplicates.
- For a [payment channel](/payment-channels) (`per_customer`), `isPaid` is always false. Credit `event.data.transfer` on each `payment.confirmed`, once per `webhookId`.

## Events

| Type | When |
| --- | --- |
| `payment.seen` | A transfer was detected on chain but is not [confirmed](/glossary). On payment channels it fires for each detected incoming deposit |
| `payment.dropped` | A previously seen unconfirmed transfer disappeared from the chain before confirming |
| `payment.confirmed` | The payment is paid and confirmed. A payment channel sends one for each confirmed transfer |
| `payment.partial` | A confirmed transfer left the payment short. Not sent while the total is below the [minimum](/amounts) for the coin |
| `payment.overpaid` | More than the asked amount arrived |
| `payment.forwarded` | The money reached your destination |
| `payment.deferred` | The money could not be forwarded. It is still at the payment address |
| `payment.wrong_network` | The money arrived on another network |
| `payment.wrong_asset` | Another coin from [the list](/amounts) arrived |
| `destination.changed` | The owner wallet added, changed or retired a destination |
| `webhook.ping` | An endpoint test |

New event types can be added at any time, so answer 2xx to unknown types.

## Retries

Anything other than 2xx within 10 seconds counts as a failure. zkpay retries after 30 seconds, doubles the wait up to 6 hours, and stops after 72 hours. You can also resend any event from the dashboard payment detail page.

## Without the SDK

Each request includes three headers:

```text
webhook-id: evt_01KDSYWEJRNZNVM0JSY01JJQXD
webhook-timestamp: 1767176551
webhook-signature: eip712v1,<signer address>,<65-byte signature>
```

The signature is EIP-712 typed data with domain `name: "zkpay-webhook"`, `version: "1"`, and type `Webhook(string id,uint64 timestamp,bytes32 bodyHash)` where `bodyHash` is `keccak256` of the raw body bytes. Refuse timestamps more than 300 seconds away from now, recover the signer, and compare it against your pinned signer address.
