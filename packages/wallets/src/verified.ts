import type { WalletBrowseEntry } from './links.ts';

/**
 * Every entry starts `unverified` until a dated phone test record is merged (D-128, D-155).
 * Flipping an entry to `verified` requires `testedAt` and its companion record path.
 */
export const VERIFIED_WALLET_BROWSE_LINKS: readonly WalletBrowseEntry[] = Object.freeze([
  {
    id: 'metamask-eip155',
    name: 'MetaMask',
    family: 'eip155',
    host: 'link.metamask.io',
    template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-03.md',
  },
  {
    id: 'base-app-eip155',
    name: 'Base App',
    family: 'eip155',
    host: 'go.cb-w.com',
    template: 'https://go.cb-w.com/dapp?cb_url={pageUrl}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-03.md',
  },
  {
    id: 'trust-eip155',
    name: 'Trust Wallet',
    family: 'eip155',
    host: 'link.trustwallet.com',
    template: 'https://link.trustwallet.com/open_url?coin_id=60&url={pageUrl}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-03.md',
  },
  {
    id: 'phantom-solana',
    name: 'Phantom',
    family: 'solana',
    host: 'phantom.com',
    template: 'https://phantom.com/ul/browse/{pageUrl}?ref={pageOrigin}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-05.md',
  },
  {
    id: 'solflare-solana',
    name: 'Solflare',
    family: 'solana',
    host: 'solflare.com',
    template: 'https://solflare.com/ul/v1/browse/{pageUrl}?ref={pageOrigin}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-05.md',
  },
  {
    id: 'slush-sui',
    name: 'Slush',
    family: 'sui',
    host: 'my.slush.app',
    template: 'https://my.slush.app/browse/{pageUrl}',
    status: 'unverified',
    record: 'docs/12-roadmap/WAL-07.md',
  },
]);
