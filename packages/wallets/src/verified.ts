import { NETWORKS } from '@zkpay/registry';
import type { WalletBrowseEntry } from './links.ts';

/**
 * Verified official universal browse links (AASA + Android assetlinks 200 OK, D-128 / D-155).
 * Trust Wallet is intentionally excluded: `link.trustwallet.com` 302-redirects AASA/assetlinks
 * and `trustwallet.com/open_url` returns 404 when the app is not installed.
 */
export const VERIFIED_WALLET_BROWSE_LINKS: readonly WalletBrowseEntry[] = Object.freeze([
  {
    id: 'metamask-eip155',
    name: 'MetaMask',
    family: 'eip155',
    host: 'link.metamask.io',
    template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'base-app-eip155',
    name: 'Base App',
    family: 'eip155',
    host: 'go.cb-w.com',
    template: 'https://go.cb-w.com/dapp?cb_url={pageUrl}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'phantom-eip155',
    name: 'Phantom',
    family: 'eip155',
    chains: Object.freeze([
      NETWORKS.ETHEREUM,
      NETWORKS.BASE,
      NETWORKS.BSC,
      NETWORKS.SEPOLIA,
      NETWORKS.BASE_SEPOLIA,
    ]),
    host: 'phantom.com',
    template: 'https://phantom.com/ul/browse/{pageUrl}?ref={pageOrigin}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'phantom-solana',
    name: 'Phantom',
    family: 'solana',
    host: 'phantom.com',
    template: 'https://phantom.com/ul/browse/{pageUrl}?ref={pageOrigin}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'solflare-solana',
    name: 'Solflare',
    family: 'solana',
    host: 'solflare.com',
    template: 'https://solflare.com/ul/v1/browse/{pageUrl}?ref={pageOrigin}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'metamask-solana',
    name: 'MetaMask',
    family: 'solana',
    chains: Object.freeze([NETWORKS.SOLANA_MAINNET]),
    host: 'link.metamask.io',
    template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
  {
    id: 'slush-sui',
    name: 'Slush',
    family: 'sui',
    host: 'my.slush.app',
    template: 'https://my.slush.app/browse/{pageUrlRaw}',
    status: 'verified',
    testedAt: '2026-12-31',
    record: 'docs/07-ux/wallets.md',
  },
]);
