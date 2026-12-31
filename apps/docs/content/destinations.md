# Choose a destination

A destination is the wallet that receives your money on a network. It is part of every payment id, so nobody can change it for a payment that exists, and that includes zkpay.

## Use a wallet you control

For live payments, the best choice is a cold wallet, a hardware wallet or a multisig. zkpay only needs the address. Never put its private key on a server, and never connect it to a website.

Use another wallet to sign in to the dashboard. The sign-in wallet manages your account, and zkpay cannot recover or replace it if you lose it. Your existing payments would still reach their destination.

## Set it

With an account, set one active destination for each network you accept under [Destinations](https://app.zkpay.cc/settings/destinations). Live destinations and test destinations are kept separate: switch between live mode and test mode in the dashboard to manage each one.

On EVM networks (`Ethereum`, `Base`, and `BNB Smart Chain` in live mode, or their testnets in test mode), you can set one address for multiple networks with a single signature if you use a plain wallet, or set a different address on each network if you use a multisig, smart wallet, or exchange address.

If you select multiple EVM networks for an address that holds a smart contract on only some of them, the dashboard warns you so you do not turn on a network where that contract is not deployed.

Your owner wallet signs each change, so a stolen API key cannot redirect your money. When you give `createZkpay` an `apiKey`, every `createPayment` and `getOrCreateChannel` call sends money to your active dashboard destination for that network.

Without an account, leave out `apiKey` and pass `destination` on each payment.

| Mode | Networks |
| --- | --- |
| Live | Ethereum, Base, BNB Smart Chain, Solana, Sui |
| Test | Ethereum Sepolia, Base Sepolia, BNB Smart Chain Testnet, Solana Devnet, Sui Testnet |

## Change it

Update your address under [Destinations](https://app.zkpay.cc/settings/destinations) with one signature from your owner wallet. You do not need to change your code or keep a list of old wallets.

New payments on that network go to the new wallet right away. Older payments and [payment channels](/payment-channels) keep paying their original wallet, and `getPayment`, `listPayments` and `verifyWebhook` keep working for them as before.

If you ever need to stop sharing an older address because it is no longer safe, retire it on the same screen. Anyone who opens an older link on that network to a retired address sees a warning, while a normal replacement shows no warning. Retiring a testnet destination never warns on mainnet payments, even with the same address.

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

zkpay runs the same check only on the target network when you create a payment or set a destination, and refuses one that fails.

| Network | What does not work |
| --- | --- |
| Ethereum, Base, BNB Smart Chain | A contract that refuses the network's own coin |
| Solana | A token account or a program. Use the address of the wallet |
| Sui | The id of an object. Use the address of the wallet |

## Exchange addresses

You can use the deposit address of an exchange, but it is a risk:

- The money arrives without a memo or tag. An exchange that needs one may never credit it.
- The money comes from a contract and not from an ordinary wallet. Some exchanges do not credit that.
- An exchange can give you a different address per network, or not support one of them. Set only the exact networks that match the address.
- The exchange can retire the address, and every payment that you made with it keeps paying it.

If you do it anyway, send yourself a small payment first and wait until the exchange has credited it.
