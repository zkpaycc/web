# Payment statuses

A payment says two things: how much money has arrived, and whether that money has reached your wallet. This page lists every status, what causes it and what to do.

## The usual course

A payment starts as `waiting`. It becomes `seen` when the network shows the transfer and `paid` when the transfer is confirmed. After that the contract forwards the money to your wallet.

| Moment | `status` | `settlement_status` | Event |
| --- | --- | --- | --- |
| You create the payment | `waiting` | `none` | |
| The network shows the transfer | `seen` | `none` | `payment.seen` |
| The transfer is confirmed | `paid` | `none` | `payment.confirmed` |
| zkpay sends the forwarding transaction | `paid` | `pending` | |
| The money is in your wallet | `paid` | `forwarded` | `payment.forwarded` |

Fulfil the order at the third step. From then on the money can only go to your wallet.

## Every status

`status` and `amount_status` have the same values, except that `status` is `held` while the money cannot be forwarded.

| Status | What happened | What to do |
| --- | --- | --- |
| `waiting` | No money has arrived yet | Wait |
| `seen` | A transfer is on the network but not confirmed | Show it to your customer, and do not fulfil yet |
| `paid` | The exact amount is confirmed | Fulfil |
| `paid_within_tolerance` | Slightly less arrived, within the [tolerance](/amounts#accept-a-small-difference) you allow | Fulfil |
| `overpaid` | More than the amount is confirmed | Fulfil. Your wallet gets all of it |
| `paid_late` | The full amount came after `quote_expiry` | Decide whether you accept the old price |
| `partial` | Some money is confirmed, but not enough | Ask your customer to send the rest to the same address |
| `below_minimum` | So little arrived that it is below the [minimum](/amounts#minimum-amounts) | The same. The money waits at the address |
| `wrong_asset` | Another coin from the list arrived | Look at the transfer, and decide |
| `wrong_network` | The money arrived on another network of the same family | Look at the transfer, and decide |
| `arrivals` | A [payment channel](/payment-channels) received money | Credit each confirmed transfer |
| `held` | The money could not be forwarded | [Find out why](#when-the-money-is-held) |

New values can be added at any time. Treat one that you do not know as not paid.

## Decide in your code

`isPaid` from the SDK is true for `paid`, `paid_within_tolerance`, `overpaid` and `paid_late`. If you do not accept late payments, check for that one as well:

```ts
import { isPaid, type Payment } from '@zkpay/sdk';

export function shouldFulfil(payment: Payment): boolean {
  return isPaid(payment) && payment.amount_status !== 'paid_late';
}
```

Without the SDK, compare `amount_status` with those four values. Do not use `status` for that, because it changes to `held` when the forwarding fails, although your customer has paid.

`isDetectedInFull` is true as soon as the full amount is seen. Use it for what your customer reads on the screen, and never to fulfil.

## When a payment is confirmed

A network can undo its newest blocks. zkpay counts a transfer once that can no longer happen in practice:

| Network | zkpay waits for | How long it takes |
| --- | --- | --- |
| Ethereum | A finalized block | About 15 minutes |
| Base | A safe block, which is recorded on Ethereum | A minute or two |
| BNB Smart Chain | A finalized block | Seconds |
| Solana | A finalized slot | About 15 seconds |
| Sui | A checkpoint | Seconds |

The testnets for Ethereum, Base and BNB Smart Chain use a fixed number of blocks instead, which is [faster](/testing#how-long-a-confirmation-takes).

If the network undoes a transfer before that, the payment goes back to where it was and you get `payment.dropped`.

## When the money is held

`held` means that the money is at the payment address, and forwarding it to your wallet failed. The usual cause is a destination that refuses the coin, such as a contract that does not take ETH. The money cannot go anywhere else in the meantime.

1. Check the destination with [`checkDestination`](/destinations#check-a-destination).
2. If the destination accepts the coin again, [start the transfer yourself](/recovery). zkpay also tries again.
3. If you cannot find the cause, [write to us](https://zkpay.cc/support) with the payment id.

## Close a payment by hand

Some payments need a decision that only you can make, such as a partial payment that you accept. The dashboard lists them under Payments with the reason. Mark one as paid or ignored there, or send `marked_paid` or `ignored` to the [API](/api#post-v2-payments-id-resolution). That only records your decision. It moves no money.
