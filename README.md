# zkpay web

zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.

This repo holds the web apps and the packages they share, as one pnpm workspace.

## Workspace layout

- `apps/pay` (`@zkpay/pay`) - Local-first payer checkout, receipt, explorer, Forward tool, and create tool (`pay.zkpay.cc` and static mirrors).
- `apps/dashboard` (`@zkpay/dashboard`) - Merchant dashboard (`app.zkpay.cc`).
- `apps/docs` (`@zkpay/docs`) - Developer docs (`docs.zkpay.cc`): plain HTML pages made from the guides in `content/`, and an API reference that reads `https://api.zkpay.cc/v2/openapi.json` in the browser.
- `apps/homepage` (`@zkpay/homepage`) - The public site with its policy pages (`zkpay.cc`), made the same way as the docs. [CLAIMS.md](apps/homepage/CLAIMS.md) says where each claim comes from.
- `apps/pos` (`@zkpay/pos`) - Merchant point-of-sale PWA.
- `apps/realtime` (`@zkpay/realtime`) - Cloudflare Worker that sends open pay pages every change of their payment (`rt.zkpay.cc`).
- `packages/ui` (`@zkpay/ui`) - The theme, the [shadcn/ui](https://ui.shadcn.com) components on Tailwind CSS, and the payment components made from them. `pnpm --filter @zkpay/ui gallery` shows them all.
- `packages/site` (`@zkpay/site`) - Turns pages into static HTML at build time, with a Markdown copy of each, `404.html`, `robots.txt`, `sitemap.xml` and `llms.txt`.
- `packages/i18n` (`@zkpay/i18n`) - The texts of the pay page in English and Arabic, locale loading, RTL support, and host normalisation.
- `packages/wallets` (`@zkpay/wallets`) - Wallet connectors for EVM (EIP-6963), Solana and Sui (Wallet Standard).

## Toolchain

Requires Node.js 26 (`.nvmrc`) and pnpm (`packageManager` in `package.json`).

```bash
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
```

The logo is drawn in `packages/ui/src/brand/mark.ts`. Run `pnpm icons` after you change it, to redraw the committed icons.

## License

Business Source License 1.1 with Additional Use Grant. See [LICENSE](LICENSE).
