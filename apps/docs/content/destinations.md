# Choose a destination

A destination is the wallet that receives your money. It is part of every payment id, so nobody can change it for a payment that exists, and that includes zkpay.

## Use a wallet you control

The best choice is a cold wallet, a hardware wallet or a multisig. zkpay only needs the address. Never put its private key on a server, and never connect it to a website.

Use another wallet to sign in to the dashboard. The sign-in wallet manages your account, and zkpay cannot recover or replace it if you lose it. Your existing payments would still reach their destination.

## Set it

With an account, set one active destination for each family of networks under [Destinations](https://app.zkpay.cc/settings/destinations). The owner wallet signs each change, so a stolen API key cannot redirect your money. When you pass `apiKey` to `createZkpay`, every `createPayment` and `getOrCreateChannel` call uses your active dashboard destination automatically.

Without an account, leave out `apiKey` and pass `destination` on each payment (in both the SDK and the HTTP API).

| Family | Networks |
| --- | --- |
| EVM | Ethereum, Base, BNB Smart Chain |
| Solana | Solana |
| Sui | Sui |

## Change it

Update your address under [Destinations](https://app.zkpay.cc/settings/destinations) with one signature from your owner wallet. There is no code change and no list of old wallets to maintain.

New payments immediately use the new wallet. Older orders and [payment channels](/payment-channels) keep paying the wallet encoded in their payment id, and `getPayment`, `listPayments`, and `verifyWebhook` keep working for them automatically.

If you ever need to stop sharing an older address because it is no longer safe, retire it on the same screen. Anyone who opens an older link to a retired address sees a warning, while a normal replacement shows no warning.

## Check a destination

`checkDestination` looks for an address that cannot receive the money:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay();

const { status } = await zkpay.checkDestination(
  'base-sepolia',
  '0x1111111111111111111111111111111111111111',
);

console.log(status);
```

`accepted` means that nothing speaks against the wallet, and `refused` that it cannot receive the money. With `unchecked` the network could not be read, so try again later.

zkpay does the same check when you create a payment and when you set a destination, and refuses one that fails.

| Network | What does not work |
| --- | --- |
| Ethereum, Base, BNB Smart Chain | A contract that refuses the network's own coin |
| Solana | A token account or a program. Use the address of the wallet |
| Sui | The id of an object. Use the address of the wallet |

## Exchange addresses

You can use the deposit address of an exchange, but it is a risk:

- The money arrives without a memo or tag. An exchange that needs one may never credit it.
- The money comes from a contract and not from an ordinary wallet. Some exchanges do not credit that.
- The exchange can retire the address, and every payment that you made with it keeps paying it.

If you do it anyway, send yourself a small payment first and wait until the exchange has credited it.
