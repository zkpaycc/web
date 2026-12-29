# Amounts and networks

Every amount on the wire is a string of digits in the coin's smallest unit, going in and coming out. zkpay never converts it silently, so what you send is what the customer is asked for. The SDK also takes a `bigint`. Raw decimal strings and JavaScript numbers are refused.

## Human-readable decimal helpers

When your app works with user-facing prices such as `'25.00'`, convert explicitly with `parseAssetAmount` and `formatAssetAmount` from `@zkpay/sdk`. Both helpers are also re-exported from `@zkpay/checkout`.

```ts
import { formatAssetAmount, parseAssetAmount } from '@zkpay/sdk';

const baseUnits = parseAssetAmount('25.00', 'base-sepolia', 'USDC');
const display = formatAssetAmount(baseUnits, 'base-sepolia', 'USDC');

console.log(baseUnits, display);
```

This keeps decimal conversion explicit and prevents decimal-place mistakes across networks where the same symbol uses different decimals (for example USDC is 6 decimals on Base and 18 decimals on BNB Smart Chain).

## Decimals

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

## Any amount (payment channels)

Leave `amount` out to create a reusable [payment channel](/payment-channels) that accepts any amount, any number of times, at one address.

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

## Small amounts

Our bot calls the contract for you and pays the network fee, so it waits until a minimum has arrived, which depends on the coin. If your payment is below the minimum, the answer has a warning with the code `below_sweep_threshold`. The money waits at its address until more arrives or you [forward it yourself](/recovery).

## Prices that expire

`quote_expiry` is a UTC time such as `2027-01-31T12:00:00Z`. In the SDK it is `quoteExpiry`, a `Date`. It shows the customer how long your price holds. It does not close the address. Money that comes later still reaches you, and the payment then ends as `paid_late`.
