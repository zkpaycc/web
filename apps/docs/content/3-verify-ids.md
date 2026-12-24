# Checking payment ids

A payment id holds everything about a payment: the network, the asset, the amount, your destination and the contract that forwards the money. The deposit address is computed from it. Anyone can do that sum without asking zkpay.

The SDK creates ids on your own server and checks each answer from the API against them, so a wrong destination never gets through. If you get an id from anywhere else, check it before you show it to a customer:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

export function isMine(paymentId: string): boolean {
  try {
    zkpay.assertOwnId(paymentId);
    return true;
  } catch {
    return false;
  }
}
```

`assertOwnId` throws when the id is damaged or pays someone else.

If you call the HTTP API without the SDK, decode each id yourself and compare its destination with yours. The format and its test vectors are in the [spec repo](https://github.com/zkpaycc/spec).

## Reading a deposit from the chain

`readDeposit` asks the chain, not zkpay. It shows money only until the sweep moves it to your wallet.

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
