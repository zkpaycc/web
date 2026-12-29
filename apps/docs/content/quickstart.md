# Quickstart

Create a payment on a testnet, pay it yourself and check on your server that it is paid. It takes about ten minutes, and you need no account.

You need the address of a wallet that you control and, to pay, two free [test coins](/testing). The SDK runs on Node.js 26 or newer. Any other language can use the HTTP API.

## 1. Create a payment

Say which network, which coin, how much, and which wallet gets the money. Replace the wallet in the example with your own.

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

For the TypeScript example, install the SDK first with `npm install @zkpay/sdk`.

The response has the whole payment. These are the fields that you need now:

```json
{
  "id": "zkpay1qgqszqcpfg6pgs343...",
  "status": "waiting",
  "checkout_url": "https://pay.zkpay.cc/p/zkpay1qgqszqcpfg6pgs343..."
}
```

An `amount` is always a string of digits in the smallest unit of the coin, so 10 USDC on Base is `10000000`. `parseAssetAmount` does that sum for you. [Amounts and networks](/amounts) has the decimals of each coin on each network.

## 2. Save the payment id

Store `id` with the order in your own database before you show anything to your customer. It is how you know later which order the money belongs to.

## 3. Send your customer to the checkout

Redirect to `checkout_url`. The page shows the amount, the address and a QR code, connects to wallets, and follows the payment until it is confirmed.

Open the page yourself and pay with your test coins. The payment goes from `waiting` to `seen` within seconds, and to `paid` about half a minute later on Base Sepolia.

## 4. Check that it is paid

Read the payment again and look at its status:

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

`isPaid` is true once enough money is confirmed on the network. That includes a payment that came late, was more than you asked, or was short by no more than your tolerance. [Payment statuses](/payment-statuses) explains each outcome.

> [!WARNING]
> Take the payment id from your own database, never from the browser or a link. Anyone can create a tiny payment to your wallet and pay it, and that one is paid too.

## What happens to the money

The checkout shows an address that belongs to this payment only. The contract behind it can do one thing: forward the money to your wallet, minus the 0.5% fee. zkpay starts that transaction for you and pays the network fee. If zkpay ever disappears, you or anyone else can [start it yourself](/recovery).

## Next steps

- [Receive webhooks](/webhooks), so that your server hears about a payment without asking.
- [Choose how the checkout opens](/checkout-and-embed), and where your customer goes afterwards.
- [Create an account](https://app.zkpay.cc) to see your payments in a dashboard and to use [API keys](/api-basics).
- [Go live](/go-live) with the checklist.
