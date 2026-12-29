# Terms of use

What zkpay does, what it doesn't do, and what is up to you. This version is from 29 December 2026.

## What zkpay is

zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.

The software is the pay page, the dashboard, the API with its webhooks, the SDK and the recovery tool. The contracts run on public blockchains. Once a contract is deployed, nobody can change, pause or remove it, and that includes us. "You" in these terms is anyone who uses the software, and by using it you agree to them.

## What it costs

When a contract forwards money, it pays zkpay a fee of 0.5%, rounded up to the coin's smallest unit, and sends the rest to your wallet in the same transaction. We charge nothing else. If the money can't be forwarded, no fee is taken. The fee of a payment that exists never changes.

The networks charge their own fees. The payer pays for their own transfer, and whoever calls the contract pays for the forward. On Solana, a payer can also have to pay for [an account for the coin](/fees).

## What we do

- We watch the networks for payments and show what we see on the pay page, in the dashboard and through the API.
- We send signed webhooks for the payments you registered, and try up to 20 times over about 7.5 hours if your server doesn't accept them. Once it has failed for an hour, each event gets one last try.
- Our bot calls the contract for you and pays the network fee, once a [minimum](/networks) has arrived. It can't change where the money goes, and anyone else can make the same call.

## What we don't do

- We don't hold, control or redirect your money, and we can't refund, reverse, freeze or recover it.
- We don't check who pays you, who owns a wallet address, or what is being sold.
- We don't exchange coins for other money.
- We don't promise that our bot sees every payment, or that it forwards one by a certain time. Money below the minimum waits at its address until more arrives or somebody forwards it.
- We don't give legal, tax or investment advice.

## What is up to you

- Enter the right wallet address for the right network, use a wallet you control and not an exchange's address, and look after its keys. A payment can only ever go to the wallet it was created for.
- Save the payment id with your order. It is what you need to collect the money without us.
- Follow the laws that apply to you and to what you sell, and pay your own taxes.
- Tell your customers who you are. A zkpay link doesn't prove it.
- Don't use zkpay to cheat people or to break the law, and don't attack or flood our servers. Research in good faith is welcome, as the [security page](/security) explains.

## Testnets

Only testnets are open today, and their coins are worth nothing. We may reset our test data and delete test payments and accounts at any time. No outside firm has audited the contracts.

## No warranty

We provide the software as it is, without a warranty of any kind, and you use it at your own risk. Software has bugs, networks stop or change their rules, and coin issuers can freeze their own coins. As far as the law allows, we are not liable for money, data or business that you lose by using zkpay.

## Changes

We may change these terms and the software, or stop running our servers. The date at the top says which version you are reading, and [older ones](https://github.com/zkpaycc/web/commits/main/apps/homepage/content/terms.md) stay public. A change never reaches a contract that is already deployed. You can still collect the payments you created, as long as the network runs and the coin isn't frozen.

## Contact

Write to [support@zkpay.cc](mailto:support@zkpay.cc).
