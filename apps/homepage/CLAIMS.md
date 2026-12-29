# Where each claim comes from

The site only says what one of these sources shows. When a source changes, change the page. When you add a claim, add its row. Where a row says "tested", `pnpm test` fails when the page and the source disagree.

`docs` and `contracts` are private repos today. `D-03` and the like are decisions in `docs/01-decisions`.

## The money

| Claim | Source |
| --- | --- |
| A payment address can only pay the merchant and the fee. There is no owner, no admin and no pause | `docs/04-contracts/README.md`, rule I-2. The pay page checks the contract before it shows an address (`apps/pay/src/pipeline.ts`) |
| Anyone can make the contract forward the money, and it always goes to the same wallet | D-03, `ts-sdk/packages/sdk/src/*/sweep.ts` |
| The fee is 0.5%, rounded up, paid in the same transaction, and not taken when the money can't be forwarded | `computeEip155Fee` in `@zkpay/sdk/evm/sweep` works out every amount on the pages. `docs/04-contracts/README.md`, rule I-5 |
| The first USDC or USDT payment to an address on Solana also costs about 0.00075 SOL, and some exchanges may not be able to make it | `getMinimumBalanceForRentExemption(165)` gave 754,475 lamports on 25 December 2026. `docs/07-ux/checkout.md`, "Solana token account for exchange payers" |
| Our bot calls the contract and pays the network fee, once a minimum has arrived | `app/apps/sweeper`. The minimums are tested |
| Neither the merchant nor zkpay pays anything on chain before the customer pays, so there is no balance to top up | D-195. Our bot pays from its own wallets: `app/apps/sweeper` |
| Our bot doesn't see money that arrived before a link was registered | `docs/12-roadmap/MON-02.md`. Change the answers when that is built |
| The money can be collected without our servers, with one command or by hand | `ts-sdk/packages/recover`, `spec/recovery` |
| Money sent over the wrong Ethereum-style network can often be collected | `docs/07-ux/checkout.md`, "Wrong network" |
| An exchange may never credit money that comes from a contract | D-154 |
| USDC and USDT can be frozen by the companies behind them, in any wallet | The blacklist functions of both contracts |
| On Sui, Circle could stop USDC from being forwarded by blocking the wallet that gets our fee | `docs/04-contracts/sui.md`, "DenyList v2" |

## Networks, coins and time

| Claim | Source |
| --- | --- |
| The networks, coins, minimums, and what is open | `@zkpay/registry`, tested. A test also fails when a main network opens, and lists the sentences that then have to change |
| On BNB Smart Chain, USDC and USDT are Binance's versions | [CoinGecko on USDT](https://www.coingecko.com/en/coins/binance-bridged-usdt-bnb-smart-chain) and [on USDC](https://www.coingecko.com/en/coins/binance-bridged-usdc-bnb-smart-chain) name the contracts in the registry. That they are the same contracts is tested |
| No outside firm has audited the contracts | `docs/audits/README.md`: every audit so far was internal |
| A payment counts as paid after a minute or two on Ethereum (6 blocks), about 20 seconds on Base (100 blocks), and a few seconds on BNB Smart Chain, Solana and Sui | Single chain-level finality policy in `spec/registry/data/config.json`, shared by mainnets and testnets. Measured on 29 December 2026: Ethereum 12.24 s/block with depth 6 (~72 s, matching Binance live `minConfirm=6`); Base 0.20 s/block with depth 100 (~20 s, matching Binance live `lockConfirm=100`); BNB Smart Chain `finalized` (BEP-126, 1 to 2 s); Solana `finalized` (0 to 1 slot lag, ~1 to 2 s); Sui certified checkpoint (~1 to 2 s). Ethereum and Base use confirmation depth, not L1 finality, so don't write "final" for them |
| An example payment of 10 USDC is enough to be forwarded automatically on every network | The minimums in `@zkpay/registry`. The create tool starts with the same amount, and its test compares the two |
| Circle gives out 20 test USDC at a time | [faucet.circle.com](https://faucet.circle.com), read on 25 December 2026 |

## The software

| Claim | Source |
| --- | --- |
| The QR code on the front page opens the example checkout | A browser test scans it. The payment's terms are tested, and it is registered with the live API. The payment channel next to it and the pictures further down are drawings with made-up numbers |
| The checkout ends with a receipt to print or save, and opens as a page, or in a popup on a desktop | `apps/pay/src/checkout`, and "Open a popup" in `apps/docs/content/checkout-and-embed.md` |
| The code examples compile against the SDK and checkout packages | `apps/docs/src/guides.test.ts` compiles every TypeScript snippet in `apps/docs/content/` |
| Nobody needs an account to create a payment | `POST /v2/payments` is public (`app/apps/api/src/controllers/payments.controller.ts`) |
| We never ask for an email address or a password | D-187 |
| With an account, the dashboard searches and exports the payments created with it, and shares them with a team | `apps/dashboard/src/screens/PaymentsScreen.tsx` and `apps/dashboard/src/screens/TeamScreen.tsx` |
| The SDK works out every payment address on the merchant's server, and refuses one that doesn't pay their wallet | `assertOwnPayment` in `ts-sdk/packages/sdk/src/own-ids.ts` |
| The SDK makes the id of a one-time payment on the merchant's server, and checks the one our API makes for a payment channel | `ts-sdk/packages/sdk/src/mint.ts` and `payments.ts` |
| Your customer can go back to the shop once the money is seen or confirmed | `return_on` and the Fast Return settings, D-203 |
| A payment channel sends a webhook for each transfer | `app/libs/domain/src/projection`, and "Credit each deposit" in `apps/docs/content/payment-channels.md` |
| Webhooks are signed, and sent up to 20 times over about 7.5 hours | `app/apps/relay/src/signing-service.ts` and `core/retry-policy.ts` |
| With an account, a merchant can accept small differences | `tolerance_bps` in `app/apps/api/src/controllers/merchants.controller.ts` |
| A payment can show until when its price holds | `quote_expiry`, in `apps/docs/content/amounts.md` |
| The explorer checks the contract on every network, and compares the address on Ethereum, Base and BNB Smart Chain | `apps/pay/src/pipeline.ts`, `checkAnchor` of each adapter in `@zkpay/sdk` |
| The pay page warns when a recipient on Ethereum, Base or BNB Smart Chain is on a sanctions list, and blocks nothing | `apps/pay/src/sanctions-check.ts`, D-160 |
| The licence lets anyone run the pay page, the dashboard and the backend, on zkpay's own contracts | `LICENSE`, D-148 |

## Privacy and security

| Claim | Source |
| --- | --- |
| What we store about a payment and an account | `app/libs/db/src/entities/index.ts` |
| An IP address is stored only as a keyed hash, and an API key only as a hash | `app/apps/api/src/common/request-context.ts`, `app/apps/api/src/auth/api-key-token.ts` |
| Request logs are kept for 30 days, load balancer logs for 90, backups for 14 | Google Cloud's default for logs, `app/terraform/modules/gcp/edge`, `app/terraform/modules/gcp/data` |
| No analytics and no cookies | D-124, `scripts/check-no-analytics.ts` |
| What stays in the browser | Everything that calls `saveSetting` in `packages/ui/src/lib/settings.ts`, `apps/pay/src/explorer/watch/watch-store.ts`, `apps/dashboard/src/session/session.ts`, `packages/site/src/code-language.ts` and `apps/homepage/src/demo/orders.ts` |
| Who runs the nodes that we and the pay page ask | `app/terraform/live/rpc-config.json`, `@zkpay/registry/public-rpcs` |
| How fast we answer a security report, and when it can be published | `SECURITY.md` |
