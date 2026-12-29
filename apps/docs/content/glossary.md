# Glossary

The words in the guides, the API and the dashboard, and what each one means.

| Word | Meaning |
| --- | --- |
| Payment | One request for money: a network, a coin, your wallet and usually an amount |
| One-time payment | A payment with a fixed amount, for one order or invoice. `kind` is `single` |
| Payment channel | An address for one customer that takes any amount, any number of times. `kind` is `per_customer` |
| Payment id | The text that starts with `zkpay1`. It holds the whole payment, and the payment address is computed from it |
| Payment ref | A short code such as `7W301-Z651K`, for people to read out |
| Reference id | Your own label for a payment, such as an order number |
| Payment address | Where your customer sends the money. Each payment has its own. The field is `deposit_address` |
| Destination | Your wallet, where the money ends up |
| Forward | Move the money from the payment address to your wallet, minus the 0.5% fee. The command line tool calls it a sweep |
| Checkout | The page on `pay.zkpay.cc` that shows your customer how to pay |
| Fast Return | A setting that lets your customer go back to your shop when the money is seen, before it is confirmed |
| Smallest unit | The smallest part of a coin. One USDC on Base is 1,000,000 of them |
| Minimum | The amount from which forwarding is worth its network fee |
| Tolerance | How much a payment may be short and still count as paid |
| Seen | The network shows the transfer but could still undo it |
| Confirmed | The transfer counts. [How long that takes](/payment-statuses#when-a-payment-is-confirmed) depends on the network |
| Webhook | A signed message that zkpay sends to your server when a payment changes |
| Testnet | A copy of a network for trying things out, with coins that are worth nothing |
| Mainnet | A network with real money |
