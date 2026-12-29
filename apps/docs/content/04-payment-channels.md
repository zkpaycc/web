# Payment channels

A payment channel (`kind: 'per_customer'`) gives a customer, exchange user, or app account a permanent deposit address that accepts any amount, any number of times, with no memo or destination tag needed.

## Create or reuse a customer channel

Use `getOrCreateChannel` on your backend with an API key. zkpay sends `reuse_channel: true` so concurrent requests for the same `(reference_id, network, asset, destination)` return the same permanent channel, and the SDK verifies the returned destination locally before returning it:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function getUserDepositAddress(userId: string) {
  const channel = await zkpay.getOrCreateChannel({
    network: 'base-sepolia',
    asset: 'USDC',
    referenceId: `customer:${userId}`,
  });
  return {
    paymentId: channel.payment.id,
    depositAddress: channel.depositAddress,
    checkoutUrl: channel.checkoutUrl,
  };
}
```

If you later rotate your active destination wallet for a family, the next `getOrCreateChannel` call creates a new channel paying your new wallet while old channels keep paying the wallet encoded in their payment ID.

## Embed the channel component

The `<zkpay-channel>` element decodes the `payment-id` in the browser, verifies `expected-destination` locally before showing any address, renders a crisp QR code with checksum-grouped address display, and streams live incoming deposits over WebSocket:

```html
<script type="module" src="https://unpkg.com/@zkpay/checkout/dist/browser.js"></script>
<zkpay-channel
  payment-id="zkpay1..."
  expected-destination="0x1111111111111111111111111111111111111111"
></zkpay-channel>
```

Pass a `channels` JSON array (`[{ "label": "Base", "paymentId": "...", "expectedDestination": "..." }]`) to show a multi-network tab switcher.

## Per-transfer webhooks

For payment channels, `isPaid(payment)` is always `false` because there is no target amount to finish. Instead, handle each transfer individually:

- `payment.seen`: fires for each detected incoming deposit (never credit final balance on this event).
- `payment.confirmed`: fires once per confirmed transfer. Deduplicate by `webhookId` and credit `event.data.transfer.amount`.
- `payment.dropped`: fires if a previously seen unconfirmed deposit disappeared from the chain before confirming.

See [Webhooks](/webhooks) for verification code.
