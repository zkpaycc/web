# Questions and answers

Short answers about [getting paid](#getting-paid), [cost and networks](#cost-and-networks), [safety](#safety), [building](#building) and [the rules](#rules).

## Getting paid

### How does a payment work?

You create a payment and get an address that belongs to it alone. Your customer sends the money there from their wallet or an exchange. The contract at that address then sends it to your wallet, minus the 0.5% fee.

### Do I need an account?

No. A wallet address is enough to [create a payment link](https://pay.zkpay.cc/new) or to use the API. An account adds a list of your payments, API keys and one place for your webhooks. You sign in to it with a wallet, so we never ask for an email address or a password.

### What do my customers need?

A wallet or an exchange account with the coin you ask for, and enough to cover the network's fee. Paying is a normal transfer, so there is nothing to sign up for and nothing to approve.

### How long does it take?

The checkout page usually shows the payment within seconds. It counts as paid once the network has confirmed it, which takes a few seconds on Solana, Sui and BNB Smart Chain, a minute or two on Base, and about 17 minutes on Ethereum. Then our bot calls the contract, which sends the money to your wallet.

### What if a customer sends too little, too much or too late?

Nothing is lost. The payment shows what happened, and whatever arrived goes to your wallet as soon as it reaches the [minimum](/networks) our bot waits for. A customer who sent too little can send the rest to the same address. With an account, you can also choose to accept small differences.

### How do I refund someone?

You send the money back from your own wallet. Ask the customer for an address first, because money that came from an exchange often can't go back to where it came from. We can't refund anyone, since we never have the money.

### Are there chargebacks?

No. Once a payment is confirmed, the customer can't take it back. Neither can a bank, and neither can we.

### Can I set a price in dollars?

You ask for an amount of a coin. USDC and USDT are meant to be worth one US dollar each, so 25 USDC is a simple way to ask for 25 dollars. For other coins your shop does the conversion, and you can show until when the price holds.

### Can I get the money into my bank account?

Not through zkpay. The money arrives in your wallet as the coin your customer paid with. To turn it into dollars or euros, you sell it on an exchange where you have an account. Don't use the exchange's address as your wallet in zkpay, though. The exchange may never credit [money that comes from a contract](https://docs.zkpay.cc/destinations).

## Cost and networks

### What does it cost?

0.5% of each payment, and nothing else. The contract pays it to zkpay in the same transaction that pays you, and our bot pays the network fee for that. Your customer pays the network fee of their own transfer, and on Solana sometimes a little more. [See the fees in numbers](/fees).

### Which networks and coins can I use?

Base, BNB Smart Chain, Ethereum, Solana and Sui, with USDC, USDT and each network's own coin. Not every network has all three, so check [the full list](/networks).

### Can I take real payments today?

Not yet. Only test networks are open, and their coins are worth nothing. Mainnets, where the money is real, open after the contract audits. A test network has fewer coins and otherwise works the same way, so you can build and try it now.

### Why is my money still at the payment address?

Every forward costs our bot a network fee, so it waits until a [minimum](/networks) has arrived. It doesn't see money that came before the link was registered with us, and now and then it can miss a payment. Whatever the reason, the money can only go to you, and you can [forward it yourself](https://docs.zkpay.cc/recovery).

## Safety

### Can zkpay take or freeze my money?

No. The address your customer pays is a contract with one rule: send the money to your wallet, minus the 0.5% fee. Nobody holds a key that can change that, and that includes us. The companies that issue USDC and USDT can freeze their coins, here as in any other wallet.

### Who moves the money to my wallet?

The contract does. Our bot calls the contract for you and pays the network fee. It can't change where the money goes, and anyone else can make the same call.

### Have the contracts been audited?

Not yet. The audits come first, and mainnets open after them. Nobody can change a contract once it is live, us included, so a mistake in one could not be repaired. That is why only test networks are open until then.

### What if zkpay shuts down?

You can still collect your payments, as long as the network runs and the coin isn't frozen. Keep the payment id. With it, a wallet with a little of the network's coin and [one command](https://docs.zkpay.cc/recovery), the contract pays you without any of our servers.

### What if I lose my wallet?

We can't get it back, because we never had its key. If it is the wallet your money goes to, every payment you already created still pays it, so create new ones for another wallet. If it is only the wallet you sign in with, you lose your zkpay account, but the money still goes where it always went.

### What if a customer uses the wrong network or coin?

If it is another coin from [our list](/networks), it is forwarded like any payment. A coin that is not on the list waits at the payment address until you forward it yourself.

Money sent over another Ethereum-style network can often be collected too, but not on every network. It goes to your wallet's address on that network, and anyone can send it there. So use a wallet that you control on all of them.

### How do I spot a fake zkpay?

Our sites are zkpay.cc and addresses that end in .zkpay.cc. None of them asks for your seed phrase or private key, and nobody from zkpay does either. We have no chat bot. If you paid somebody, a page that wants you to connect your wallet to get your money back is a scam. Here are [our real addresses](/support#our-real-addresses).

## Building

### How do I add it to my product?

Your server creates a payment with one request, you send the customer to the checkout page, and you ship when a signed webhook says that it is paid. The [first guide](https://docs.zkpay.cc) walks you through it.

### Can my AI assistant or agent use it?

Yes. Give a coding agent [this prompt](https://docs.zkpay.cc/agents) and it finds the docs in Markdown and an API that needs no account. An agent with a wallet of its own can also be the customer: it reads the payment and sends a normal transfer.

### How do I know that an order is paid?

Wait for the signed `payment.confirmed` webhook, and ship when it is about a payment id you saved and `isPaid` is true. You can also ask the API about that id at any time. Never ship because the customer came back from the checkout page, since anyone can open the page they come back to.

### Can I run it myself?

Yes. The SDK makes payment ids on your own server, and the pay page, the dashboard and the backend are [on GitHub](https://github.com/zkpaycc). Their license lets you run them for yourself or for others, as long as the payments use zkpay's own contracts.

## Rules

### Is zkpay a payment processor?

No. A processor takes your customer's money and passes it on. Here your customer pays a contract that can only pay you. We write the software, and your money never passes through us.

### Who is responsible for taxes and compliance?

You are, for what you sell and who you sell it to, as with any other way of getting paid. We don't know your customers, and we don't give legal or tax advice.

### Does zkpay check who is paying?

No. We don't ask payers who they are, and we don't block payments. On Ethereum, Base and BNB Smart Chain our pay page tries to look the recipient's address up in a public sanctions list, and warns the payer if it is there.
