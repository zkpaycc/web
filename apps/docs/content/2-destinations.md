# Choosing a destination

A destination is the wallet your money goes to. It is part of the payment id, so nobody can change it later, zkpay included. Changing your destination only affects ids you create afterwards.

## Use a wallet you control

Best is a cold wallet, a hardware wallet or a multisig. zkpay only needs its address. Never connect it to a website or put its private key on a server.

Keep it apart from the wallet you sign in to the dashboard with. The sign-in wallet manages your account, and it cannot be recovered or replaced if you lose it. Payments you already created still reach their destination if that happens.

## Exchange deposit addresses

zkpay accepts them, but they carry risks:

- A sweep attaches no memo or tag. If the exchange needs one to find your account, it may never credit the money.
- The money arrives from a contract call, not from a normal wallet transfer. Some exchanges do not credit those.
- The exchange can retire the address. Every id you made with it keeps paying it.

If you still want to use one, try a small payment first and wait until the exchange has credited it after the sweep.

## Addresses that do not work

| Network | Do not use |
| --- | --- |
| Ethereum, Base, BNB Smart Chain | A contract that refuses the native coin |
| Solana | A token account or a program. Use the wallet address |
| Sui | An object id. Use the wallet address |

`checkDestination` looks for these problems before you go live:

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

const check = await zkpay.checkDestination('base-sepolia');

console.log(check.status); // 'accepted', 'refused' or 'unchecked'
```

zkpay runs the same check when you create a payment and when you set a destination in the dashboard, and refuses one that fails.
