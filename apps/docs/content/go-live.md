# Go live

Work through this list before you take real money. Most of it takes a minute, and each point prevents a mistake that is hard to undo afterwards.

> Mainnet is not open yet. It is coming soon, with the same API, so you can prepare everything on a testnet today.

## Your wallets

- Use a cold wallet, a hardware wallet or a multisig as the [destination](/destinations). It only receives money, so it never has to connect to a website.
- Sign in to the dashboard with a different wallet than the one that receives the money.
- Keep the seed phrase of the sign-in wallet safe. zkpay cannot recover or replace that wallet.
- Send yourself one small payment on each network that you accept, and check that it arrives in your wallet.

## Your server

- Keep the API key in the environment of your server, never in the browser, an app or a repository.
- Save the payment id with the order before the customer sees the checkout.
- Send an [idempotency key](/api-basics#retry-a-request-safely) when you create a payment without the SDK, so that a lost response does not make a second one.
- Check the destination of each payment before you show it. With an API key, payments always go to your active dashboard destination for that network, and the SDK checks every response against its id. Without a key, the SDK builds the id from the destination you pass. If you call the HTTP API without the SDK, [check the id](/verify-ids).

## Your webhooks

- [Verify the signature](/webhooks#verify-an-event) over the raw body, and refuse everything else with a 400.
- Check that the payment id is one that you saved. A valid signature alone does not prove that.
- Store the `webhook-id` and skip an event that you have handled already.
- Respond with a 2xx within 5 seconds. Do slow work afterwards.
- Read the payment again with [`GET /v2/payments/{id}`](/api#get-v2-payments-id) if an event does not come. A job that checks open orders once an hour is enough.

## Your orders

- Fulfil on `payment.confirmed` when `isPaid` and `livemode` are both true. Never fulfil on `payment.seen`, or because the browser came back from the checkout.
- Decide what your shop does with a payment that is [late, short or too high](/payment-statuses).
- Decide what tolerance you allow in the [payment settings](https://app.zkpay.cc/settings/payments).

## Switch to live

1. Set your live destinations under Destinations in live mode. Test destinations stay separate in test mode.
2. Create a `zk_live_` key and replace the test key.
3. Send a test event to your webhook endpoint from the dashboard, and check that it arrives.
4. Change the network from a testnet to its mainnet, such as `base-sepolia` to `base`. The [decimals of a coin](/amounts) can differ between networks, so let the SDK convert the amount.
5. Make one real payment with a small amount, and follow it until it is in your wallet.

## Keep the payment ids

Store the full `zkpay1...` id of every payment for as long as you keep your books. With the id you can [collect the money yourself](/recovery), even if zkpay is gone. It is the one thing that nobody can rebuild from the chain.
