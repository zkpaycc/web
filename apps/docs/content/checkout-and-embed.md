# Add a checkout

Send your customer to the hosted checkout page, open it in a window beside your shop, or show the payment on your own page. You can try all three in the [live demo](https://zkpay.cc/demo).

| Way | Best for | What you need |
| --- | --- | --- |
| Redirect | Most shops, and every phone | The `checkout_url` of the payment |
| Popup | Desktop shops that want to stay visible | `@zkpay/checkout` |
| Pay button | Plain HTML pages and site builders | One script tag |
| Your own page | Full control over the look | `@zkpay/checkout` or the HTTP API |

## Redirect to the checkout

Every payment has a `checkout_url`. Redirect to it from your server, or from the browser:

```ts
import { openZkpayCheckout } from '@zkpay/checkout';

export function startCheckout(checkoutUrl: string): void {
  openZkpayCheckout({ checkoutUrl });
}
```

A redirect works in every browser and in the browsers inside wallet apps, and the Back button does what your customer expects.

## Bring your customer back

Set where the checkout leads when it is done, and where its back link goes:

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env.ZKPAY_API_KEY!,
});

const { payment, checkoutUrl } = await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: parseAssetAmount('12.50', 'base-sepolia', 'USDC'),
  redirectUrl: 'https://shop.example/thanks?order=1042',
  cancelUrl: 'https://shop.example/cart',
  autoRedirectSeconds: 5,
});

console.log(payment.id, checkoutUrl);
```

| Field in the API | In the SDK | What it does |
| --- | --- | --- |
| `redirect_url` | `redirectUrl` | The page your customer goes to after paying |
| `cancel_url` | `cancelUrl` | The link back to your shop while money is still missing |
| `auto_redirect_seconds` | `autoRedirectSeconds` | How long the checkout waits after the payment before it goes back by itself: 0 to 60 seconds, where 0 turns it off. It does that once. Opened again, the link shows the receipt |
| `return_on` | `returnOn` | `confirmed` waits for the confirmation, `detected` is Fast Return |

zkpay adds nothing to these links, so put your own order number in them, and you know which order your customer comes back for.

Links have to use `https`. On testnets, `http://localhost` works too. Set defaults for your whole account under [Payment settings](https://app.zkpay.cc/settings/payments), and leave the fields out.

> [!WARNING]
> Coming back to `redirect_url` proves nothing. Anyone can open that address. Fulfil the order when your server knows that the [payment is confirmed](/webhooks).

## Fast Return

On some networks a confirmation takes minutes. With Fast Return your customer can go back to your shop as soon as the full amount is seen on the network.

Choose in the [payment settings](https://app.zkpay.cc/settings/payments) when it applies:

- **Wait for confirmation**: your customer goes back once the payment is confirmed.
- **Stablecoins up to a limit**: go back early for USDC and USDT, up to an amount that you set.
- **Always**: go back early for every one-time payment.

`return_on` overrides the setting for one payment. Fast Return only changes when the browser goes back. `isPaid` and `payment.confirmed` still wait for the confirmation, so show "We are confirming your payment" on your page until then.

## Open a popup

On a desktop the checkout can open in a window of its own, so your shop stays open behind it. Call `openZkpayCheckout` in the click handler and pass it the promise of the link. The window opens at once, and goes on to the checkout when your server has created the payment:

```ts
import { openZkpayCheckout } from '@zkpay/checkout';

async function createPayment(): Promise<string> {
  const response = await fetch('/api/orders', { method: 'POST' });
  if (!response.ok) throw new Error('The order failed');
  const { checkoutUrl } = (await response.json()) as { checkoutUrl: string };
  return checkoutUrl;
}

export async function buy(): Promise<void> {
  await openZkpayCheckout({
    checkoutUrl: createPayment(),
    mode: 'popup',
    onSeen: ({ paymentId }) => {
      console.log('The money is on its way', paymentId);
    },
    onPaid: ({ paymentId }) => {
      console.log('Confirmed', paymentId);
    },
    onClose: (lastMessage) => {
      console.log('The window is closed', lastMessage?.status);
    },
  });
}
```

Don't wait for your server before you call it. Browsers block a window that opens seconds after the click. If `createPayment` fails, the window closes and `openZkpayCheckout` rejects with the same error. If you have the link already, pass it as a string.

If the window is blocked, or the browser window is narrower than 640 pixels, the checkout opens as a redirect instead.

The window closes by itself, and `onClose` always comes last. `onUpdate` hears of every change on the way:

| How it ends | What you get before `onClose` | `status` in `onClose` |
| --- | --- | --- |
| The customer paid, and the window closes | `onSeen`, `onPaid`, `onDone` | `paid` |
| The same with Fast Return, before the confirmation | `onSeen`, `onDone` | `seen` |
| The customer goes back without paying | `onCancel` | `waiting` |
| The customer leaves after paying a part | Neither `onDone` nor `onCancel` | `partial` |
| The customer closes the window | Whatever had happened by then | The last one that the checkout knew, or nothing if it was still loading |

Money can still arrive after the window is closed. Use these calls for what your page shows, and [webhooks](/webhooks) for what your shop ships.

Your page must not send `Cross-Origin-Opener-Policy: same-origin`, because that cuts the connection between the two windows. Use `same-origin-allow-popups`.

## Add a pay button

On a page without a build step, load one script and place a button. It needs a payment that your server created:

```html
{{CHECKOUT_BROWSER_SCRIPT}}

<zkpay-pay-button
  payment-id="zkpay1..."
  display-amount="25.00"
  asset="USDC"
></zkpay-pay-button>
```

Add `mode="popup"` to open a window. In a project with a bundler, call `registerZkpayElements` from `@zkpay/checkout/elements` once instead of loading the script.

## Follow a payment on your own page

`watchZkpayPayment` tells the browser about each change, for example to update an order page:

```ts
import { watchZkpayPayment } from '@zkpay/checkout';

export function followOrder(paymentId: string, show: (text: string) => void): () => void {
  return watchZkpayPayment({
    paymentId,
    onSeen: () => {
      show('We see your payment and are waiting for the confirmation.');
    },
    onPaid: () => {
      show('Your payment is confirmed.');
    },
  });
}
```

It listens on a WebSocket and asks the API every few seconds when that closes. Call the function that it returns to stop. Use it for what the customer sees, and webhooks for what your server does.

## Why there is no iframe

The checkout refuses to load inside another page. In a frame your customer cannot see that they are on `pay.zkpay.cc`, and a copy of the page with another address would look the same. A redirect and a popup both show the real address.
