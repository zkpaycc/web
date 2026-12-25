# Build with an AI agent

A coding agent can add zkpay to your project. Give it the prompt below, then check four things in what it wrote.

## The prompt

```text
Add crypto payments to this project with zkpay.

First read https://docs.zkpay.cc/llms.txt and the pages it lists that you need.
Use @zkpay/sdk and a test network. Do not write your own signing or address code.
Ask me for the wallet address that should get the money, and show it to me again when you are done.
Never ask me for a private key or a seed phrase. zkpay does not need one.
```

## What to check

- The address in `destinations` is yours. Compare it with your wallet, not with what the agent says.
- The payment id is saved with the order before the customer sees the payment.
- The order ships on a [verified webhook](/webhooks) or when `isPaid` is true, never because the browser came back from checkout.
- There is no private key or seed phrase in the code or its settings.

## What an agent can read

- [llms.txt](/llms.txt) lists these pages and the mistakes that agents make most.
- Every page here also exists as Markdown. Add `.md` to its address, as in [/webhooks.md](/webhooks.md).
- The [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) has every route of the API.

## Agents that pay

An agent with its own wallet can be the customer too. It reads `network`, `asset`, `amount` and `deposit_address` from `GET /v2/payments/<id>` and sends a plain transfer. It needs no account and no key from zkpay.
