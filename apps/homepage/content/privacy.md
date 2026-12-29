# Privacy

What zkpay stores, why, for how long, and who else sees it. This version is from 29 December 2026.

We use no analytics, no ads and no cookies. Nobody needs to give us a name, an email address or a password to pay or to get paid.

## What everyone can see

Payments happen on public blockchains. The payment address, the amount, the time, the sender's address and the recipient's wallet are visible there to anyone, for good. We can't change or delete any of it.

A payment id contains the network, the coin, the amount and the recipient's wallet. Anyone who has the link or the id can read them, and also the payment's status, its transfers, and the notes and return pages that the merchant added. So never put a customer's name or email address in the notes.

## What we store

For each payment that is registered with us:

- its id, address, terms and status, and the transfers we saw on the network, with the addresses they came from
- how it was registered, and a scrambled form of the IP address it came from, which we use to stop abuse
- what the merchant added to it: a reference, notes, pages to return to, and an address for webhooks

For a merchant account:

- the name shown in the dashboard, the wallets that may sign in, and the wallets that get paid
- API keys, scrambled so that we can't read them back
- webhook addresses, and whether our messages arrived
- payment settings, such as the difference you accept and the pages your customers return to
- a list of the changes the owner signed

We use this to show payments, send webhooks, forward money and keep the servers safe. We don't sell it.

## How long we keep it

- Payments and accounts: as long as we run zkpay, unless you ask us to delete them. Test data can be deleted at any time.
- Request logs, with the time, the address that was asked for (it can hold a payment id) and the result: 30 days.
- The logs of our load balancer, which also hold IP addresses: 90 days.
- Cloudflare's logs of the connections for live updates, which also hold IP addresses: 7 days.
- Backups: 14 days.

## What stays in your browser

The pay page remembers your language, colour theme and settings, and the payments you follow, on your own device. The dashboard remembers your colour theme, and keeps you signed in until you close the tab. This site and the docs remember your colour theme, and the docs also the programming language you chose for the examples. The demo shop remembers your orders until you close the tab. We don't get your settings or your list of payments, but the pages do ask our API about each payment they show.

## Who else is involved

- Google Cloud runs our servers and database.
- Cloudflare delivers our sites and live updates, protects the API and passes on our mail.
- Companies that run blockchain nodes, such as PublicNode, Helius and Tenderly, answer our questions about payment addresses. [The list we use](https://github.com/zkpaycc/app/blob/main/terraform/live/rpc-config.json) is public. The pay page also asks [public nodes](https://github.com/zkpaycc/spec/blob/main/registry/data/public-rpcs.json) directly from your browser, so they see your IP address, like any site you visit.
- Google's Gmail receives the mail you send to support@zkpay.cc. We keep it to answer you.

## Ask us

Write to [support@zkpay.cc](mailto:support@zkpay.cc) to see what we store about your payments or your account, to correct it, or to have it deleted. Once we have deleted a payment, our bot no longer sees money that arrives for it. We can't delete what is on a blockchain.
