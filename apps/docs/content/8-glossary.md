# Words we use

The words you meet in the guides, the API and the dashboard, and what each one means.

| Word | What it means |
| --- | --- |
| Payment | One request for money: a network, a coin, your wallet and, if you want, an amount. It is the only thing you create in zkpay |
| Payment id | The text that starts with `zkpay1`. It holds the whole payment, and the deposit address is computed from it. Save it |
| Payment ref | A short code such as `7W301-Z651K` for people to read out. It finds a payment in zkpay, but you cannot rebuild the payment from it |
| Reference id | Your own label for a payment, such as an order number |
| Deposit address | Where the customer sends the money. Each payment has its own |
| Destination | Your wallet, where the money ends up |
| Forward, or sweep | The transaction that moves the money from the deposit address to your wallet, minus the 0.5% fee. Anyone can send it, and it can only pay you |
| Checkout link | The page on pay.zkpay.cc that shows the customer how to pay |
| Asset | The coin or token to pay with, such as `USDC` or `ETH` |
| Smallest unit | The smallest piece a coin can be split into. One USDC on Base is 1,000,000 of them |
| Confirmed, or final | The network will not undo the transfer any more |
| Webhook | A signed message that zkpay sends to your server when a payment changes |
| Testnet | A copy of a network for trying things out, with coins that are worth nothing |
