# Checkout and embed

zkpay supports hosted checkout redirects, a popup checkout overlay with automatic mobile/blocker fallback, and zero-framework web components. All options are in `@zkpay/checkout`. Try them live at [zkpay.cc/demo](https://zkpay.cc/demo).

## Why there are no iframes

`pay.zkpay.cc` sends `frame-ancestors 'none'` and `X-Frame-Options: DENY`. An embedded iframe hides the real origin from the customer and makes phishing easy. Instead, use either a full redirect or `openZkpayCheckout`, which opens a real browser window showing `pay.zkpay.cc` in the address bar and communicates via origin-checked `postMessage`.

## Fast Return

For small stablecoin orders, waiting for full confirmation can make checkout feel slow. Fast Return controls when the checkout page lets the buyer return to your site:

- `off`: show the return button only after full confirmation.
- `stablecoins_up_to`: allow return as soon as a full USDC or USDT transfer is detected on chain, up to `fast_return_max_usd_cents` (configurable in [Payment settings](https://app.zkpay.cc/settings/payments)).
- `always`: allow return on detection for every one-time payment.

Override per payment with `return_on` (`'detected'` or `'confirmed'`), `auto_redirect_seconds` (`0` to `30`), `redirect_url`, and `cancel_url`:

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { payment, checkoutUrl } = await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: parseAssetAmount('12.50', 'base-sepolia', 'USDC'),
  returnOn: 'detected',
  autoRedirectSeconds: 5,
  redirectUrl: 'https://shop.example/thanks',
  cancelUrl: 'https://shop.example/cart',
});

console.log(payment.id, checkoutUrl);
```

Fast Return changes **only** browser redirect timing. `isPaid(payment)` and `payment.confirmed` webhooks still wait for confirmation before irreversible order fulfillment.

## Popup checkout

Install `@zkpay/checkout` and call `openZkpayCheckout` on a click handler. On narrow mobile viewports or if a browser blocks popups, it automatically falls back to redirecting the current tab:

```ts
import { openZkpayCheckout } from '@zkpay/checkout';

export function startCheckout(checkoutUrl: string): void {
  openZkpayCheckout({
    checkoutUrl,
    onSeen: (event) => {
      console.log('Detected on chain:', event.paymentId);
    },
    onPaid: (event) => {
      console.log('Confirmed:', event.paymentId);
    },
    onCancel: () => {
      console.log('Customer returned early');
    },
  });
}
```

## Live payment updates in the browser

Use `watchZkpayPayment` to display real-time status next to your order summary:

```ts
import { watchZkpayPayment } from '@zkpay/checkout';

export function followOrder(paymentId: string): () => void {
  return watchZkpayPayment({
    paymentId,
    onSeen: (payment) => {
      console.log('Seen:', payment.id);
    },
    onPaid: (payment) => {
      console.log('Confirmed:', payment.id);
    },
  });
}
```

It connects to `wss://rt.zkpay.cc/v2/payments/{id}/ws` and falls back to polling `GET /v2/payments/{id}` when a WebSocket closes.

## Custom elements

Register `<zkpay-pay-button>` and `<zkpay-channel>` from `@zkpay/checkout/elements`:

```ts
import { registerZkpayElements } from '@zkpay/checkout/elements';

registerZkpayElements();
```

Both elements work in plain HTML, React, Vue, Svelte, and any other frontend framework. See [Framework integrations](/integrations).
