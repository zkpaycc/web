# Webhooks

zkpay posts a signed event to your server when something happens to a payment. Register an endpoint in the [dashboard](https://app.zkpay.cc) under Webhooks. Without an account, pass `webhookUrl` to `createPayment` instead.

## Handle an event

Anyone can create a payment and point its webhook at your server, so a valid signature is not enough. Check that the payment id is one you created. `verifyWebhook` does both.

```ts
import { WebhookVerificationError, createZkpay } from '@zkpay/sdk';

interface Orders {
  hasPayment(paymentId: string): Promise<boolean>;
  markPaid(paymentId: string, eventId: string): Promise<void>;
}

const zkpay = createZkpay({
  destinations: { eip155: '0x1111111111111111111111111111111111111111' },
});

export async function handleWebhook(request: Request, orders: Orders): Promise<Response> {
  const rawBody = await request.text();
  try {
    const { event, webhookId } = await zkpay.verifyWebhook(rawBody, request.headers, {
      expectedPaymentId: (paymentId) => orders.hasPayment(paymentId),
      expectedMerchantId: process.env['ZKPAY_MERCHANT_ID'] ?? '',
    });
    const payment = event.data.payment;
    if (event.type === 'payment.confirmed' && payment?.status === 'paid') {
      await orders.markPaid(payment.id, webhookId);
    }
    return new Response(null, { status: 204 });
  } catch (error) {
    if (error instanceof WebhookVerificationError) return new Response(null, { status: 400 });
    throw error;
  }
}
```

- Pass the raw body. Parsing it and turning it back into text changes the bytes and breaks the signature.
- `webhookId` stays the same when an event is sent again. Store it and skip the ones you have seen.
- Events can arrive out of order. `payment.sequence` goes up with each change, so ignore one that is lower than the last you applied.
- Answer 2xx only after your database has committed.
- `expectedMerchantId` is for `destination.changed` and `webhook.ping`, which have no payment.
- `payment.confirmed` also fires for `paid_within_tolerance` and `paid_late`. Decide what your shop does with those.

## Events

| Type | When |
| --- | --- |
| `payment.seen` | A transfer was detected but is not final. Good for a status message, never for shipping |
| `payment.confirmed` | A transfer is final and the payment is paid |
| `payment.partial` | A final transfer left the payment short |
| `payment.overpaid` | More than the asked amount arrived |
| `payment.forwarded` | The money reached your destination |
| `payment.deferred` | Your destination refused the money. It is still safe in the deposit |
| `payment.wrong_network` | The money arrived on another network |
| `payment.wrong_asset` | Another token arrived |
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
