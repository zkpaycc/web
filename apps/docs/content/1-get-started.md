# Get started

zkpay gives every payment its own deposit address. Your customer sends a plain transfer to it, and the contract behind the address can only forward the money to your wallet, minus a 0.5% fee. zkpay never holds a key that could move it anywhere else.

> Only testnets are open today: Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet and Sui Testnet. Mainnets open after the contract audits.

## 1. Install the SDK

It needs Node.js 26 or newer.

```sh
npm install @zkpay/sdk
```

## 2. Create a payment

You need no account for this. Put the wallet that should receive the money in `destinations`: `evm` for Ethereum, Base and BNB Smart Chain, `solana` and `sui` for those.

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { payment, checkoutUrl } = await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '25.00',
});

console.log(payment.id, checkoutUrl);
```

The networks open today are `sepolia`, `base-sepolia`, `bnb-testnet`, `solana-devnet` and `sui-testnet`.

Save `payment.id` with your order before you show anything to the customer. The amount is a decimal string, or a `bigint` in the token's smallest unit. It is never a JavaScript number.

## 3. Send the customer to checkout

Redirect to `checkoutUrl`. The page shows the address, the amount and a QR code, and follows the payment until it confirms. Any wallet or exchange that can send a normal transfer can pay.

## 4. Wait for the webhook

Fulfil the order when a signed `payment.confirmed` event arrives, never from the browser redirect. [Webhooks](/webhooks) shows how to check one.

## Let the customer choose the network

`createOrder` makes one payment per network and one checkout page that offers them all.

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: {
    evm: '0x1111111111111111111111111111111111111111',
    solana: 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m',
  },
});

const { order, checkoutUrl } = await zkpay.createOrder({
  orderId: 'ORD-4411',
  networks: ['base-sepolia', 'solana-devnet'],
  asset: 'USDC',
  amount: '25.00',
});

console.log(order.handle, checkoutUrl);
```

## Making retries safe

By default each call makes a new id with a new address. If your server might retry, set `orderSecret` and pass an `orderId`: the same order then always gives the same id.

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  apiKey: process.env['ZKPAY_API_KEY'] ?? '',
  orderSecret: process.env['ZKPAY_ORDER_SECRET'] ?? '',
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

await zkpay.createPayment({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '25.00',
  orderId: 'ORD-4411',
});
```

`orderSecret` is at least 32 bytes and stays on your server. With an `apiKey` the payment also shows up in your [dashboard](https://app.zkpay.cc) and in `listPayments()`.

## What goes where

| Where | What to put there |
| --- | --- |
| A wallet's send field | The deposit address, or its QR code |
| An exchange withdrawal | The deposit address and the network, exactly as the exchange names it. No memo |
| Chat, email or an invoice | The checkout link |
| Your database, webhooks and receipts | The full payment id, `zkpay1...` |
