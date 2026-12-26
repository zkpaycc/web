# Checking payment ids

A payment id holds everything about a payment: the network, the asset, the amount, your destination and the contract that forwards the money. The deposit address is computed from it. Anyone can do that sum without asking zkpay.

The SDK creates ids on your own server and checks each answer from the API against them, so a wrong destination never gets through. If you get an id from curl or anywhere else, check it before you show it to a customer:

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

`assertOwnId` throws when the id is damaged or pays someone else. It does not tell you who created the payment. Anyone can create one to your wallet, so never use this check to decide what to ship, or as `isMyPayment` in a [webhook](/webhooks).

If you call the HTTP API without the SDK, decode each id yourself and compare its destination with yours. The format and its test vectors are in the [spec repo](https://github.com/zkpaycc/spec).

## Creating an id without zkpay

`createPaymentId` makes a payment id on your server and calls nobody. The address works at once, but our bot does not watch it or forward its money until someone registers the id. Do that before anyone pays, because our bot does not see money that arrived earlier. A plain request is enough:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { id, deposit } = await zkpay.createPaymentId({
  network: 'base-sepolia',
  asset: 'USDC',
  amount: '10000000',
});

console.log(id, deposit.address);
```

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Content-Type: application/json" \
  -d '{ "id": "zkpay1..." }'
```

## Reading a deposit from the chain

`readDeposit` asks the chain, not zkpay. It shows money once it is final, which takes about 15 minutes on Ethereum, two on Base and seconds on the other networks, and only until the sweep moves it to your wallet.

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

It uses a public RPC. A dishonest one can report money that is not there, so set your own before you ship something valuable on the strength of this read:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
  rpcs: { 'base-sepolia': process.env['BASE_SEPOLIA_RPC_URL'] ?? '' },
});
```
