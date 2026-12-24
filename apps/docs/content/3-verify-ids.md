# Checking payment ids

A payment id holds everything about a payment: the network, the asset, the amount, your destination and the contract that forwards the money. The deposit address is computed from it. Anyone can do that sum without asking zkpay.

The SDK creates ids on your own server and checks each answer from the API against them, so a wrong destination never gets through. If you get an id from anywhere else, check it before you show it to a customer:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { eip155: '0x1111111111111111111111111111111111111111' },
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

`readDeposit` asks your own RPC, not zkpay. It shows money only until the sweep moves it to your wallet.

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { eip155: '0x1111111111111111111111111111111111111111' },
});

export async function printBalances(paymentId: string): Promise<void> {
  const { deposit, balances } = await zkpay.readDeposit(paymentId, {
    rpc: 'https://sepolia.base.org',
  });
  console.log(deposit, balances);
}
```
