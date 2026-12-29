# Choose a destination

A destination is the wallet that receives your money. It is part of every payment id, so nobody can change it for a payment that exists, and that includes zkpay.

## Use a wallet you control

The best choice is a cold wallet, a hardware wallet or a multisig. zkpay only needs the address. Never put its private key on a server, and never connect it to a website.

Use another wallet to sign in to the dashboard. The sign-in wallet manages your account, and zkpay cannot recover or replace it if you lose it. Your existing payments would still reach their destination.

## Set it

Without an account, name the wallet in each payment: `destination` in the API, or `destinations` in the SDK.

With an account, set one active destination for each family of networks under [Destinations](https://app.zkpay.cc/settings/destinations). The owner wallet signs each change, so a stolen API key cannot redirect your money.

| Family | Networks | In the SDK |
| --- | --- | --- |
| EVM | Ethereum, Base, BNB Smart Chain | `evm` |
| Solana | Solana | `solana` |
| Sui | Sui | `sui` |

## Change it

A new destination applies to the payments that you create from then on. Older payments keep paying the old wallet, so keep access to it for as long as customers can still pay them. That matters most for [payment channels](/payment-channels), which never end.

In the SDK, put the new wallet first and keep the old one behind it:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: {
    evm: ['0x2222222222222222222222222222222222222222', '0x1111111111111111111111111111111111111111'],
  },
});
```

New payments go to the first wallet. The others still count as yours, so the events of older payments keep passing the check.

> [!WARNING]
> With an API key, the wallet in your code has to be the active destination of your account. Between changing one and changing the other, `createPayment` fails with `destination_not_pinned`, so do both at a quiet time.

## Check a destination

`checkDestination` looks for an address that cannot receive the money:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const { status } = await zkpay.checkDestination('base-sepolia');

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
