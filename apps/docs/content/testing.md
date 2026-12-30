# Test payments

Every network has a testnet: a copy where the coins are free and worth nothing. A test payment goes through the same API, the same checkout and the same kind of contract as a real one.

## Get test coins

To pay in a token such as USDC, your wallet also needs a little of the network's own coin for the network fee.

| Network | Name to send | Network coin | USDC |
| --- | --- | --- | --- |
| Base Sepolia | `base-sepolia` | [Faucets for ETH](https://docs.base.org/get-started/get-funds) | [Circle faucet](https://faucet.circle.com) |
| Ethereum Sepolia | `sepolia` | [Google Cloud faucet](https://cloud.google.com/application/web3/faucet/ethereum/sepolia) | [Circle faucet](https://faucet.circle.com) |
| BNB Smart Chain Testnet | `bnb-testnet` | [BNB Chain faucet](https://www.bnbchain.org/en/testnet-faucet) | Not available |
| Solana Devnet | `solana-devnet` | [Solana faucet](https://faucet.solana.com) | [Circle faucet](https://faucet.circle.com) |
| Sui Testnet | `sui-testnet` | [Sui faucet](https://faucet.sui.io) | [Circle faucet](https://faucet.circle.com) |

Base Sepolia is the easiest to start with: any Ethereum wallet works, and a payment confirms in about 20 seconds.

> [!WARNING]
> Send test coins only to a test payment. A coin that you send on another network than the one on the checkout page does not count for the payment.

## Test keys and live keys

An API key works in one mode. A key that starts with `zk_test_` sees testnets only, and one that starts with `zk_live_` sees mainnets only. The dashboard has a switch between the two.

Webhook endpoints serve both modes, or you can pass `webhook_url` on a single payment. Destinations are separate for test mode and live mode, so changing a testnet address never touches your live payments. Check `livemode` in each payment, so that a test payment never fulfils a real order.

## Try each outcome

Your customers will not always pay the exact amount in time. Create a payment for each case and look at what your code does:

| To get | Do this |
| --- | --- |
| `paid` | Send the exact amount |
| `partial` | Ask for 10 USDC on Base Sepolia and send 2 |
| `overpaid` | Ask for 2 USDC on Base Sepolia and send 3 |
| `paid_late` | Set `quote_expiry` to two minutes from now and pay after that |
| `wrong_asset` | Ask for USDC on Base Sepolia and send ETH to the same address |
| `below_minimum` | Ask for 10 USDC on Base Sepolia and send 0.5 |

[Payment statuses](/payment-statuses) says what each one means and what to do about it.

## Test your webhook endpoint

zkpay has to reach your server from the internet, so `localhost` does not work as an endpoint. While you develop, use a tunnel that gives your machine a public `https` address.

1. Add the address in the dashboard under Webhooks. zkpay sends a signed `webhook.ping` and expects a 2xx response within 5 seconds.
2. Pay a test payment and watch `payment.seen` and `payment.confirmed` come in.
3. Send the same event again from the payment's page in the dashboard, and check that your code does not fulfil the order twice.

The test suite of your own project needs no network. The SDK checks a signed body offline, and the [spec repository](https://github.com/zkpaycc/spec/tree/main/vectors/webhooks) has signed sample bodies, valid and forged.

## How long a confirmation takes

| Testnet | From payment to `paid` |
| --- | --- |
| Base Sepolia | About 20 seconds (100 blocks) |
| Ethereum Sepolia | About 1 to 2 minutes (6 blocks) |
| BNB Smart Chain Testnet | Seconds |
| Solana Devnet | Seconds |
| Sui Testnet | Seconds |

Mainnets use the same confirmation rules as testnets. See [when a payment is confirmed](/payment-statuses#when-a-payment-is-confirmed).
