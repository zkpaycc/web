# Words we use

The words you meet in the guides, the API and the dashboard, and what each one means.

| Word | What it means |
| --- | --- |
| Payment | One request for money: a network, a coin, your wallet and, if you want, an amount |
| One-time payment | A fixed-amount payment (`kind: 'single'`) for a single order or invoice |
| Payment channel | A reusable open-amount deposit address (`kind: 'per_customer'`) that accepts deposits repeatedly |
| Fast Return | A checkout setting that lets payers return to your site as soon as a full transfer is detected on chain, while confirmation webhooks still wait for confirmation |
| Payment id | The text that starts with `zkpay1`. It holds the whole payment, and the deposit address is computed from it |
| Payment ref | A short code such as `7W301-Z651K` for people to read out |
| Reference id | Your own label for a payment, such as an order number or `customer:alice` |
| Deposit address | Where the customer sends the money. Each payment has its own |
| Destination | Your wallet, where the money ends up |
| Forward, or sweep | The transaction that moves the money from the deposit address to your wallet, minus the 0.5% fee |
| Checkout link | The page on pay.zkpay.cc that shows the customer how to pay |
| Asset | The coin or token to pay with, such as `USDC` or `ETH` |
| Smallest unit | The smallest piece a coin can be split into. One USDC on Base is 1,000,000 of them |
| Seen | The network has the transfer but could still undo it. Never fulfill irreversible orders on seen |
| Confirmed | zkpay counts the transfer. Takes a few seconds on Solana, Sui and BNB Smart Chain, a minute or two on Base and about 17 minutes on Ethereum |
| Final | The transfer can't be undone any more. A confirmed transfer is final on every network but Base |
| Webhook | A signed message that zkpay sends to your server when a payment changes |
| Testnet | A copy of a network for trying things out, with coins that are worth nothing |
