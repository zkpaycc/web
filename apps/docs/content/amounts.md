# Amounts and networks

Every amount in the API is a string of digits in the smallest unit of the coin. The same coin can have different decimals on different networks, so convert with the SDK or with the table below.

## Convert a price

`parseAssetAmount` turns a price into the smallest unit, and `formatAssetAmount` turns it back:

```ts
import { formatAssetAmount, parseAssetAmount } from '@zkpay/sdk';

const amount = parseAssetAmount('25.00', 'base-sepolia', 'USDC');
const price = formatAssetAmount(amount, 'base-sepolia', 'USDC');

console.log(amount, price);
```

That prints `25000000 25.00`. The API refuses a decimal point, and the SDK refuses JavaScript numbers, because both lose money through rounding. The SDK also takes a `bigint`.

> [!WARNING]
> 10 USDC is `10000000` on Base, which has 6 decimals, and `10000000000000000000` on BNB Smart Chain, which has 18. Convert for the network that the customer pays on.

## Networks and coins

| Network | Name to send | Coin | Decimals | Minimum |
| --- | --- | --- | --- | --- |
| Ethereum | `ethereum` | USDC | 6 | 10 |
| Ethereum | `ethereum` | USDT | 6 | 10 |
| Ethereum | `ethereum` | ETH | 18 | 0.005 |
| Base | `base` | USDC | 6 | 1 |
| Base | `base` | ETH | 18 | 0.0005 |
| BNB Smart Chain | `bnb` | USDC | 18 | 1 |
| BNB Smart Chain | `bnb` | USDT | 18 | 1 |
| BNB Smart Chain | `bnb` | BNB | 18 | 0.002 |
| Solana | `solana` | USDC | 6 | 1 |
| Solana | `solana` | USDT | 6 | 1 |
| Solana | `solana` | SOL | 9 | 0.002 |
| Sui | `sui` | USDC | 6 | 1 |
| Sui | `sui` | SUI | 9 | 0.6 |
| Ethereum Sepolia | `sepolia` | USDC | 6 | 10 |
| Ethereum Sepolia | `sepolia` | ETH | 18 | 0.005 |
| Base Sepolia | `base-sepolia` | USDC | 6 | 1 |
| Base Sepolia | `base-sepolia` | ETH | 18 | 0.0005 |
| BNB Smart Chain Testnet | `bnb-testnet` | tBNB | 18 | 0.002 |
| Solana Devnet | `solana-devnet` | USDC | 6 | 1 |
| Solana Devnet | `solana-devnet` | SOL | 9 | 0.002 |
| Sui Testnet | `sui-testnet` | USDC | 6 | 1 |
| Sui Testnet | `sui-testnet` | SUI | 9 | 0.6 |

Only the testnets are open today. The API has the same list with token addresses at [`/v2/registry`](https://api.zkpay.cc/v2/registry). `network` also takes the ids that you find there, such as `eip155:84532`.

## Minimum amounts

The contract forwards the money to your wallet in a transaction of its own. zkpay starts it and pays the network fee, so it waits until enough has arrived. The table shows that minimum for each coin. It can be higher for a while when network fees rise.

You can create a payment for less. The response then has a warning with the code `below_sweep_threshold`, and the money waits at the payment address until more arrives or you [forward it yourself](/recovery).

## Let the customer choose the amount

Leave `amount` out. That creates a [payment channel](/payment-channels), which takes any amount, any number of times:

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

## Hold a price for a limited time

Set `quote_expiry` to a UTC time such as `2027-01-31T12:00:00Z`, at least a minute from now. In the SDK it is `quoteExpiry`, a `Date`. The checkout shows your customer how long the price holds.

The address stays open after that. Money that comes later still reaches your wallet, and the payment ends as [`paid_late`](/payment-statuses), so you can decide whether you accept the old price.

## Accept a small difference

Some wallets and exchanges take their fee out of the amount, so a payment arrives a few cents short. Set a tolerance in the [payment settings](https://app.zkpay.cc/settings/payments), and a payment within it counts as paid, with the status `paid_within_tolerance`.
