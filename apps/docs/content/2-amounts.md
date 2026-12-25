# Amounts and networks

Every amount is a string of digits in the coin's smallest unit, going in and coming out. zkpay never converts it, so what you send is what the customer is asked for. The SDK also takes a `bigint`. It refuses a decimal point and a JavaScript number.

To get the smallest unit, move the decimal point to the right by the number of decimals. USDC on Base has 6, so 10 USDC is `10000000`.

## Decimals

The same coin can have different decimals on another network. USDC has 18 on BNB Smart Chain, so 10 USDC there is `10000000000000000000`.

| Network | Name to send | Decimals |
| --- | --- | --- |
| Ethereum | `ethereum` | USDC 6, USDT 6, ETH 18 |
| Base | `base` | USDC 6, ETH 18 |
| BNB Smart Chain | `bnb` | USDC 18, USDT 18, BNB 18 |
| Solana | `solana` | USDC 6, USDT 6, SOL 9 |
| Sui | `sui` | USDC 6, SUI 9 |
| Ethereum Sepolia | `sepolia` | USDC 6, ETH 18 |
| Base Sepolia | `base-sepolia` | USDC 6, ETH 18 |
| BNB Smart Chain Testnet | `bnb-testnet` | tBNB 18 |
| Solana Devnet | `solana-devnet` | USDC 6, SOL 9 |
| Sui Testnet | `sui-testnet` | USDC 6, SUI 9 |

The API has the same list, with token addresses, at [`/v2/registry`](https://api.zkpay.cc/v2/registry). It answers with ids such as `eip155:84532`, which `network` takes too.

## Any amount

Leave `amount` out to take any amount, any number of times, at one address. That suits tips, donations and top-ups. It works with each coin in the table above.

```sh
curl https://api.zkpay.cc/v2/payments \
  -H "Content-Type: application/json" \
  -d '{
    "network": "base-sepolia",
    "asset": "ETH",
    "destination": "0x1111111111111111111111111111111111111111"
  }'
```

```ts
import { createZkpay } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: '0x1111111111111111111111111111111111111111' },
});

await zkpay.createPayment({ network: 'base-sepolia', asset: 'ETH' });
```

Each arrival sends its own `payment.confirmed` webhook. There is no amount to reach, so `isPaid` is always false for such a payment.

On Ethereum, Base and BNB Smart Chain, the address becomes a contract the first time its money is forwarded. A wallet that sends ETH or BNB to it with exactly 21,000 gas will then fail, and the money stays with the sender.

## Small amounts

Our bot calls the contract for you and pays the network fee, so it waits until a minimum has arrived, which depends on the coin. It can't change where the money goes, and anyone else can make the same call. If your payment is below the minimum, the answer has a warning with the code `below_sweep_threshold`. The payment still works. The money waits at its address until more arrives or you [forward it yourself](/recovery).

## Prices that expire

`quote_expiry` is a UTC time such as `2027-01-31T12:00:00Z`. In the SDK it is `quoteExpiry`, a `Date`. It shows the customer how long your price holds. It does not close the address. Money that comes later still reaches you, and the payment then ends as `paid_late`.
