# Security

What protects your money, what doesn't, and how to report a problem.

## What nobody can change

- Your wallet is part of the payment address. Another wallet gives another address, so nobody can point an existing payment somewhere else.
- The contracts have no owner and no admin. Nobody can pause them, change them or take money out.
- Anyone can tell a contract to forward its money. It always goes to your wallet, minus the 0.5% fee.
- Somebody who breaks into our servers can't touch the money at payment addresses that already exist.

## What you should know

- No outside firm has audited the contracts.
- Nobody can repair a contract. If we found a mistake in one, we would move new payments to a new contract, and our bot would forward what is waiting in the old one.
- Somebody who breaks into our servers could give out wrong details for new payments. The SDK protects you from that, because it makes the payment id on your own server, or checks the one we made for a payment channel, and refuses an answer that doesn't match. If you use the API without it, trust only the payment id in the answer: [decode it](https://docs.zkpay.cc/verify-ids), check that it holds your wallet, and send your customer to `https://pay.zkpay.cc/p/` followed by that id.
- The companies that issue USDC and USDT can freeze their coins in any wallet or contract.
- On Sui, USDC can't be forwarded while Circle, its issuer, blocks the wallet that gets our fee. We don't expect that. It would delay your money, not lose it.
- We can't recover a wallet you lost. Nobody but you has its key.

## Check it yourself

Paste a payment id into [the explorer](https://pay.zkpay.cc/x). Your browser reads the wallet from the id and works out the payment address. On Ethereum, Base and BNB Smart Chain it also asks the contract for the address and compares the two. On Solana and Sui it checks that the contract is ours and that nobody can change it.

The [spec](https://github.com/zkpaycc/spec) has the format of the id, the address of every contract, and what you need to collect your money by hand.

## Report a problem

Write to [support@zkpay.cc](mailto:support@zkpay.cc) with "security" in the subject, or send us [a private report on GitHub](https://github.com/zkpaycc/spec/security/advisories/new). Please don't open a public issue.

What we promise:

- We tell you within 2 business days that we got your report, and within 5 what we make of it.
- We aim to fix a critical problem within 7 days, a high one within 30 and a medium one within 90.
- We publish what happened once it is fixed, and name you if you want that. If it isn't fixed after 90 days, you are free to publish.
- We don't take action against research in good faith that stays in scope, leaves other people's money and data alone, and doesn't flood our servers.

In scope are the contracts, also on testnets, the `@zkpay/*` packages and `zkpay-recover`, the pay page, the dashboard, and the API with its webhooks.

Not in scope are other companies' wallets and exchanges, tricking the people who work on zkpay, and reports that only say that anyone can create a zkpay link. That is how it is meant to work.
