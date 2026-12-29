# Build with an AI agent

A coding agent can add zkpay to your project. This page has a prompt to give it, and four things to check in what it wrote.

## The prompt

```text
Add crypto payments to this project with zkpay.

First read https://docs.zkpay.cc/llms.txt and the pages it lists that you need.
Use @zkpay/sdk and a test network. Do not write your own signing or address code.
Ask me for the wallet address that should get the money, and show it to me again when you are done.
Never ask me for a private key or a seed phrase. zkpay does not need one.
```

## Recommended helpers

Use `@zkpay/checkout` for hosted checkout redirects (default), optional desktop popup mode, live payment watching, pay buttons, and channel embeds.

- Use `parseAssetAmount` and `formatAssetAmount` for human-readable prices instead of hand-multiplying decimals.
- Use `getOrCreateChannel` for reusable customer deposit channels.
- Use `isDetectedInFull` only for UX / Fast Return, and `isPaid` + `payment.confirmed` for order fulfillment.

## What to check

- The address in `destinations` is yours. Compare it with your wallet, not with what the agent says.
- The payment id is saved with the order before the customer sees the payment.
- The order ships only when `isPaid` is true for a payment id you saved. The payment comes from a [verified `payment.confirmed` webhook](/webhooks) or from `getPayment`, never from the browser that came back from checkout.
- There is no private key or seed phrase in the code or its settings.

## What an agent can read

- [llms.txt](/llms.txt) lists these pages and the mistakes that an agent is likely to make.
- Every page here also exists as Markdown. Add `.md` to its address, as in [/webhooks.md](/webhooks.md). The front page is [/index.md](/index.md).
- The [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) has every route of the API.

## Agents that pay

An agent with its own wallet can be the customer too. It asks for the payment with `GET /v2/payments/<id>`. When `amount_status` is `waiting`, nobody has paid yet, so it sends `amount` of `asset` on `network` to `deposit_address` with a plain transfer. When `amount` is null, the payer decides how much.
