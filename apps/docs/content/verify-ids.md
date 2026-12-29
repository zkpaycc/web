# Check a payment id

A payment id holds everything about a payment: the network, the coin, the amount, your wallet and the contract that forwards the money. Anyone can compute the payment address from it, so you never have to trust the answer of a server.

## Check that an id pays you

The SDK creates ids on your own server and compares every response from the API with them. If an id comes from anywhere else, check it before you show it to a customer:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export function paysMyWallet(paymentId: string): boolean {
  try {
    zkpay.assertOwnId(paymentId);
    return true;
  } catch {
    return false;
  }
}
```

`assertOwnId` throws when the id is damaged or pays somebody else.

> [!WARNING]
> This does not say who created the payment. Anyone can create one to your wallet, so never use this check to decide what to fulfil, or as `isMyPayment` in a [webhook](/webhooks).

In another language, decode the id yourself and compare its destination with yours. The [spec repository](https://github.com/zkpaycc/spec) has the format and test vectors.

## Create an id without zkpay

`createPaymentId` works on your server and calls nobody:

```ts
import { createZkpay, parseAssetAmount } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { id, deposit } = await zkpay.createPaymentId({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: parseAssetAmount('10.00', 'base-sepolia', 'USDC'),
});

console.log(id, deposit.address);
```

The address works at once, but zkpay does not watch it until you register the id. Do that before anyone pays, because zkpay does not look for money that arrived earlier:

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Content-Type: application/json" \
  -d '{ "id": "zkpay1..." }'
```

## Read a balance from the chain

`readDeposit` asks the network and not zkpay. It shows money once it is [confirmed](/payment-statuses#when-a-payment-is-confirmed), and only until it is forwarded to your wallet:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export async function printBalances(paymentId: string): Promise<void> {
  const { deposit, balances } = await zkpay.readDeposit(paymentId);
  console.log(deposit, balances);
}
```

Set `rpcs` in `createZkpay` to your own RPC endpoints before you rely on the answer. Without it, the SDK asks a public one.
