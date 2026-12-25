# Get started

zkpay gives every payment its own deposit address. Your customer sends a plain transfer to it, and the contract behind the address can only forward the money to your wallet, minus a 0.5% fee. zkpay never holds a key that could move it anywhere else.

> Only testnets are open today: Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet and Sui Testnet. Mainnets open after the contract audits.

Working with a coding agent? [Give it this prompt](/agents).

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
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { payment, checkoutUrl } = await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
});

console.log(payment.id, checkoutUrl);
```

`10000000` is 10 USDC. Every amount is a whole number in the coin's smallest unit, and [Amounts and networks](/amounts) has the decimals of each one.

In the SDK, `evm` is your wallet on Ethereum, Base and BNB Smart Chain. Add `solana` and `sui` to take payments there.

## 2. Save the payment id

Save `payment.id` with the order in your own database before you show anything to the customer. It is how you know later what the money was for.

## 3. Send the customer to checkout

Redirect to `checkoutUrl` (`checkout_url` in the API). The page shows the address, the amount and a QR code, and follows the payment until it confirms. Any wallet or exchange that can send a normal transfer can pay.

To try all of it, create the payment with the address of your own wallet and pay it yourself. You need two test coins on Base Sepolia, both free: USDC, which [Circle](https://faucet.circle.com) gives out 20 at a time, and a little ETH for the network fee, from one of the sites that [Base lists](https://docs.base.org/get-started/get-funds).

## 4. Ship when it is paid

Ship when a signed [webhook](/webhooks) says the payment is paid, never when the browser comes back from checkout. You can also ask at any time, with the payment id you saved:

```sh
curl https://api.zkpay.cc/v2/payments/zkpay1...
```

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

`isPaid` is true once the payment is confirmed on the network, also when it came late, was more than you asked, or was short by no more than the tolerance in your settings. It is always false for a payment that can be paid many times. Without the SDK, check that `amount_status` is `paid`, `paid_within_tolerance`, `paid_late` or `overpaid`.

## curl or the SDK

Both create the same payment. The difference is who makes the payment id, which holds the wallet that gets the money.

- With curl, zkpay makes it. You trust zkpay to use your wallet, so check that `destination` in the answer ends with your address before you show the payment to anyone. Upper and lower case can differ in an address that starts with `0x`, and in no other.
- With the SDK, your own server makes it, and the SDK checks every answer against it. zkpay cannot change where the money goes.

## Making retries safe

Every call makes a new payment with a new address. The SDK tries a request up to three times, always with the same payment. If `createPayment` still throws, the payment may exist already, and calling it again makes another one. That is harmless as long as you only show the customer a payment that you saved.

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

If your own code runs twice for one order, look in your database first and show the payment you saved.

## Use an account

With an API key from the [dashboard](https://app.zkpay.cc), your payments show up there and you can list them.

A key only creates payments to a wallet that you signed for in the dashboard, so somebody who steals the key cannot send your money elsewhere. With curl you can then leave `destination` out, and zkpay uses that wallet. If you have several active wallets for a network, say which one.

A reference id puts your own label on a payment, such as an order number:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
  referenceId: 'ORD-4411',
});
```

Only you can see the reference id. It never changes the payment, and two payments can share one. Without a key it is not stored, and the answer has a warning that says so.

`metadata` takes notes of your own as well, such as `{ "cart": "4411" }`, with or without a key. The values have to be text. Everyone who has the payment id can read them, your customer included, so never put a name, an email address or a remark about the customer there.

## What goes where

| Where | What to put there |
| --- | --- |
| A wallet's send field | The deposit address, or its QR code |
| An exchange withdrawal | The deposit address and the network, exactly as the exchange names it. No memo |
| Chat or email | The checkout link |
| Your database, webhooks and receipts | The full payment id, `zkpay1...` |
