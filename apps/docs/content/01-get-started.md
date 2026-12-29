# Get started

zkpay gives every payment its own deposit address. Your customer sends a plain transfer to it, and the contract behind the address can only forward the money to your wallet, minus a 0.5% fee. zkpay never holds a key that could move it anywhere else.

> Only testnets are open today: Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet and Sui Testnet. Mainnets open after the contract audits.

Want to try it before writing code? Open the [live checkout demo](https://zkpay.cc/demo). Working with a coding agent? [Give it this prompt](/agents).

## Two payment modes

- **One-time payment (`single`)**: fixed amount for an order, subscription, or invoice. Supports [Fast Return](/checkout-and-embed#fast-return), popup checkout, auto-redirect, and printable receipts.
- **Payment channel (`per_customer`)**: permanent open-amount deposit address for a customer, exchange user, or tip jar. Accepts deposits repeatedly and sends per-transfer webhooks. See [Payment channels](/payment-channels).

## 1. Create a payment

You need no account for this. Say which network, which coin, how much, and which wallet should get the money. With curl:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Content-Type: application/json" \
  -d '{
    "network": "base-sepolia",
    "asset": "USDC",
    "amount": "10000000",
    "destination": "0x1111111111111111111111111111111111111111"
  }'
```

Or with the SDK, which needs Node.js 26 or newer (`npm install @zkpay/sdk`):

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { payment, checkoutUrl } = await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: parseAssetAmount('10.00', 'base-sepolia', 'USDC'),
});

console.log(payment.id, checkoutUrl);
```

`parseAssetAmount('10.00', 'base-sepolia', 'USDC')` returns `'10000000'` in the coin's smallest unit. The wire API always takes whole integer strings, never decimal strings. See [Amounts and networks](/amounts).

In the SDK, `evm` is your wallet on Ethereum, Base and BNB Smart Chain. Add `solana` and `sui` to take payments there.

## 2. Save the payment id

Save `payment.id` with the order in your own database before you show anything to the customer. It is how you know later what the money was for.

## 3. Send the customer to checkout

Redirect to `checkoutUrl` (`checkout_url` in the API), or open it as a popup with `@zkpay/checkout` so the customer stays on your site. See [Checkout and embed](/checkout-and-embed) and [Framework integrations](/integrations).

To try all of it, create the payment with the address of your own wallet and pay it yourself. You need two test coins on Base Sepolia, both free: USDC, which [Circle](https://faucet.circle.com) gives out 20 at a time, and a little ETH for the network fee, from one of the sites that [Base lists](https://docs.base.org/get-started/get-funds).

## 4. Ship when it is paid

Ship when a signed [webhook](/webhooks) says the payment is paid, never when the browser comes back from checkout. Even with Fast Return enabled for UX, fulfillment always waits for `payment.confirmed` or `isPaid`:

```ts
import { createZkpay, isPaid } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function isOrderPaid(order: { paymentId: string }): Promise<boolean> {
  return isPaid(await zkpay.getPayment(order.paymentId));
}
```

Take the payment id from the order in your database, never from the browser or a link. Anyone can create a tiny payment to your wallet and pay it, and `isPaid` is true for that one too.

`isPaid` is true once the payment is confirmed on the network, also when it came late, was more than you asked, or was short by no more than the tolerance in your settings. It is always false for a payment channel (`per_customer`).

## Making retries safe

With curl, send an `Idempotency-Key`. The same key and body give back the same payment for 24 hours:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Authorization: Bearer $ZKPAY_API_KEY" \
  -H "Idempotency-Key: ORD-4411" \
  -H "Content-Type: application/json" \
  -d '{
    "network": "base-sepolia",
    "asset": "USDC",
    "amount": "10000000",
    "destination": "0x1111111111111111111111111111111111111111",
    "reference_id": "ORD-4411"
  }'
```

## Use an account

With an API key from the [dashboard](https://app.zkpay.cc), your payments show up there and you can list them. Each network family has one active destination wallet that you signed for in the dashboard, so with a key you can leave `destination` out and zkpay uses that active wallet.

A reference id puts your own label on a payment, such as an order number:

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: parseAssetAmount('10.00', 'base-sepolia', 'USDC'),
  referenceId: 'ORD-4411',
});
```

## What goes where

| Where | What to put there |
| --- | --- |
| A wallet's send field | The deposit address, or its QR code |
| An exchange withdrawal | The deposit address and the network, exactly as the exchange names it. No memo |
| Chat or email | The checkout link |
| Your database, webhooks and receipts | The full payment id, `zkpay1...` |
