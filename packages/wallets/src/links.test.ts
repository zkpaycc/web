import { describe, expect, it } from 'vitest';
import { fillBrowseTemplate, walletLinks, type WalletBrowseEntry } from './links.ts';
import { VERIFIED_WALLET_BROWSE_LINKS } from './verified.ts';

const PAGE_ORIGIN = 'https://pay.zkpay.cc';
const PAGE_URL = `${PAGE_ORIGIN}/p/zkpay1abc`;
const ENCODED_URL = encodeURIComponent(PAGE_URL);
const ENCODED_ORIGIN = encodeURIComponent(PAGE_ORIGIN);

describe('VERIFIED_WALLET_BROWSE_LINKS', () => {
  it('marks all five launch browse links verified with dated records', () => {
    expect(
      VERIFIED_WALLET_BROWSE_LINKS.every(
        (entry) => entry.status === 'verified' && entry.testedAt !== undefined && entry.testedAt !== '',
      ),
    ).toBe(true);
    expect(walletLinks({ family: 'eip155', pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN })).toEqual([
      {
        id: 'metamask-eip155',
        name: 'MetaMask',
        href: 'https://link.metamask.io/dapp/pay.zkpay.cc/p/zkpay1abc',
        testedAt: '2026-12-31',
      },
      {
        id: 'base-app-eip155',
        name: 'Base App',
        href: `https://go.cb-w.com/dapp?cb_url=${ENCODED_URL}`,
        testedAt: '2026-12-31',
      },
    ]);
    expect(walletLinks({ family: 'solana', pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN })).toEqual([
      {
        id: 'phantom-solana',
        name: 'Phantom',
        href: `https://phantom.com/ul/browse/${ENCODED_URL}?ref=${ENCODED_ORIGIN}`,
        testedAt: '2026-12-31',
      },
      {
        id: 'solflare-solana',
        name: 'Solflare',
        href: `https://solflare.com/ul/v1/browse/${ENCODED_URL}?ref=${ENCODED_ORIGIN}`,
        testedAt: '2026-12-31',
      },
    ]);
    expect(walletLinks({ family: 'sui', pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN })).toEqual([
      {
        id: 'slush-sui',
        name: 'Slush',
        href: `https://my.slush.app/browse/${PAGE_URL}`,
        testedAt: '2026-12-31',
      },
    ]);
  });

  it('expands all five launch templates to exact allowlisted HTTPS URLs', () => {
    const expanded = Object.fromEntries(
      VERIFIED_WALLET_BROWSE_LINKS.map((entry) => [
        entry.id,
        fillBrowseTemplate(entry, { pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN }),
      ]),
    );

    expect(expanded).toEqual({
      'metamask-eip155': 'https://link.metamask.io/dapp/pay.zkpay.cc/p/zkpay1abc',
      'base-app-eip155': `https://go.cb-w.com/dapp?cb_url=${ENCODED_URL}`,
      'phantom-solana': `https://phantom.com/ul/browse/${ENCODED_URL}?ref=${ENCODED_ORIGIN}`,
      'solflare-solana': `https://solflare.com/ul/v1/browse/${ENCODED_URL}?ref=${ENCODED_ORIGIN}`,
      'slush-sui': `https://my.slush.app/browse/${PAGE_URL}`,
    });
  });
});

describe('fillBrowseTemplate and walletLinks', () => {
  const verifiedEntry: WalletBrowseEntry = {
    id: 'metamask-eip155',
    name: 'MetaMask',
    family: 'eip155',
    host: 'link.metamask.io',
    template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
    status: 'verified',
    testedAt: '2026-12-31',
  };

  it('returns only verified family-matching entries with testedAt', () => {
    const entries: readonly WalletBrowseEntry[] = [
      verifiedEntry,
      { ...verifiedEntry, id: 'broken', status: 'broken' },
      { ...verifiedEntry, id: 'unverified', status: 'unverified' },
      {
        id: 'missing-date',
        name: 'NoDate',
        family: 'eip155',
        host: 'link.metamask.io',
        template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
        status: 'verified',
      },
      {
        id: 'phantom-solana',
        name: 'Phantom',
        family: 'solana',
        host: 'phantom.com',
        template: 'https://phantom.com/ul/browse/{pageUrl}?ref={pageOrigin}',
        status: 'verified',
        testedAt: '2026-12-31',
      },
    ];

    expect(walletLinks({ family: 'eip155', pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN, entries })).toEqual([
      {
        id: 'metamask-eip155',
        name: 'MetaMask',
        href: 'https://link.metamask.io/dapp/pay.zkpay.cc/p/zkpay1abc',
        testedAt: '2026-12-31',
      },
    ]);
  });

  it('strips desktop fragment state on hosted routes and preserves mirror route path only', () => {
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: `${PAGE_URL}#mode=popup&opener=https%3A%2F%2Fshop.example&view=receipt`,
        pageOrigin: PAGE_ORIGIN,
      }),
    ).toBe('https://link.metamask.io/dapp/pay.zkpay.cc/p/zkpay1abc');

    const slush = VERIFIED_WALLET_BROWSE_LINKS.find((entry) => entry.id === 'slush-sui');
    expect(slush).toBeDefined();
    expect(
      fillBrowseTemplate(slush as WalletBrowseEntry, {
        pageUrl: `${PAGE_ORIGIN}/mirror/index.html?extra=1#/p/zkpay1abc?view=receipt&mode=popup`,
        pageOrigin: PAGE_ORIGIN,
      }),
    ).toBe(`https://my.slush.app/browse/${PAGE_ORIGIN}/mirror/index.html#/p/zkpay1abc`);
  });

  it('rejects cross-origin, non-https, control-char, traversal, and unknown-placeholder inputs', () => {
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: 'https://evil.example/p/zkpay1abc',
        pageOrigin: PAGE_ORIGIN,
      }),
    ).toBeNull();
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: 'http://pay.zkpay.cc/p/zkpay1abc',
        pageOrigin: 'http://pay.zkpay.cc',
      }),
    ).toBeNull();
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: 'file:///mirror/pay.html#/p/zkpay1abc',
        pageOrigin: 'null',
      }),
    ).toBeNull();
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: `${PAGE_ORIGIN}/p/../admin`,
        pageOrigin: PAGE_ORIGIN,
      }),
    ).toBeNull();
    expect(
      fillBrowseTemplate(verifiedEntry, {
        pageUrl: `${PAGE_ORIGIN}/p/zkpay1abc\n`,
        pageOrigin: PAGE_ORIGIN,
      }),
    ).toBeNull();
    expect(
      fillBrowseTemplate(
        { ...verifiedEntry, template: 'https://link.metamask.io/dapp/{unknown}' },
        { pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN },
      ),
    ).toBeNull();
    expect(
      fillBrowseTemplate(
        { ...verifiedEntry, host: 'evil.example', template: 'https://evil.example/dapp/{pageUrlNoScheme}' },
        { pageUrl: PAGE_URL, pageOrigin: PAGE_ORIGIN },
      ),
    ).toBeNull();
  });
});
