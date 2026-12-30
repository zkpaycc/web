# Build with an AI agent

A coding agent can add zkpay to your project. Give it this prompt, and check four things in what it wrote.

## Give it the prompt

```text
Add crypto payments to this project with zkpay.

First read https://docs.zkpay.cc/llms.txt and the pages it lists that you need.
Use @zkpay/sdk and a test network. Do not write your own signing or address code.
Ask me for the wallet address that should get the money, and show it to me again when you are done.
Never ask me for a private key or a seed phrase. zkpay does not need one.
```

## Check the result

- With an account, set your active destination in the dashboard and make sure `createPayment` never passes `destination`. Without an account, check that the `destination` passed to `createPayment` is yours.
- The payment id is saved with the order before the customer sees the checkout.
- The order is fulfilled only when `isPaid` is true for a payment id that you saved, from a [verified webhook](/webhooks) or from `getPayment`. It never depends on the browser coming back.
- There is no private key and no seed phrase in the code or its settings.

## What an agent can read

- [llms.txt](/llms.txt) lists these pages and the mistakes that agents tend to make.
- Every guide is also there as Markdown. Add `.md` to its address, as in [/webhooks.md](/webhooks.md), or press "Copy page" at the top.
- The [OpenAPI document](https://api.zkpay.cc/v2/openapi.json) has every route of the API.

## Let an agent pay

An agent with its own wallet can also be the customer. It reads the payment with `GET /v2/payments/{id}`. While `amount_status` is `waiting`, nobody has paid, so it sends `amount` of `asset` on `network` to `deposit_address` with an ordinary transfer. If `amount` is `null`, the agent decides how much.
