// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { WalletBrowseEntry } from '@zkpay/wallets';
import { evmNetworkOf, mint } from '../../test/payments.ts';
import { renderScreen } from '../../test/render.tsx';
import { verify } from '../../test/verified-payment.ts';
import type { VerifiedPayment } from '../pipeline.ts';
import { RequestCode } from '../components/RequestCode.tsx';
import { PayCard } from './PayCard.tsx';

const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
const DESKTOP_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/135.0.0.0 Safari/537.36';

const VERIFIED_ENTRIES: readonly WalletBrowseEntry[] = [
  {
    id: 'metamask-eip155',
    name: 'MetaMask',
    family: 'eip155',
    host: 'link.metamask.io',
    template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
    status: 'verified',
    testedAt: '2026-12-31',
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

const originalLocation = window.location;
let verified: VerifiedPayment;
let checkoutUrl: string;

beforeAll(async () => {
  const minted = await mint();
  verified = await verify(minted.id, evmNetworkOf(minted));
  checkoutUrl = `https://pay.zkpay.cc/p/${minted.id}`;
});

afterEach(() => {
  localStorage.clear();
  Object.defineProperty(window, 'location', { value: originalLocation, configurable: true });
  vi.unstubAllGlobals();
});

function openOn(device: 'phone' | 'computer', url = checkoutUrl): void {
  const isPhone = device === 'phone';
  const { protocol, origin, pathname, href, hash } = new URL(url);
  Object.defineProperty(window, 'location', { value: { protocol, origin, pathname, href, hash }, configurable: true });
  vi.stubGlobal('navigator', { userAgent: isPhone ? MOBILE_UA : DESKTOP_UA, maxTouchPoints: isPhone ? 5 : 0 });
  vi.stubGlobal('matchMedia', () => ({ matches: !isPhone }));
}

describe('RequestCode phone QR toggle', () => {
  const renderCode = () =>
    renderScreen(<RequestCode terms={verified} payment={verified} amount={25_000_000n} />);

  it('defaults to lowercase On phone on desktop, switches to Wallet QR, and switches back', () => {
    openOn('computer');
    renderCode();

    const buttons = screen.getAllByRole('button').filter((el) => el.hasAttribute('aria-pressed'));
    expect(buttons.map((el) => el.textContent)).toEqual(['On phone', 'Wallet QR']);
    expect(screen.getByRole('button', { name: 'On phone' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Wallet QR' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(checkoutUrl)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Wallet QR' }));
    expect(screen.getByRole('button', { name: 'Wallet QR' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(/^ethereum:/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'On phone' }));
    expect(screen.getByText(checkoutUrl)).toBeDefined();
  });

  it('has only the request for a wallet on a phone, which cannot scan itself', () => {
    openOn('phone');
    renderCode();

    expect(screen.queryByRole('button', { name: 'On phone' })).toBeNull();
    expect(screen.getByText(/^ethereum:/)).toBeDefined();
  });

  it('hides the phone toggle and defaults to Wallet QR on file: mirrors', () => {
    openOn('computer', `file:///index.html#/p/${verified.id}`);
    renderCode();

    expect(screen.queryByRole('group', { name: 'QR code type' })).toBeNull();
    expect(screen.getByText(/^ethereum:/)).toBeDefined();
  });
});

describe('MobileWalletLinks and PayCard gating', () => {
  const renderCard = (
    overrides: Partial<{
      payment: VerifiedPayment | undefined;
      browseLinkEntries: readonly WalletBrowseEntry[];
      hasWallet: boolean;
    }> = {},
  ) =>
    renderScreen(
      <PayCard
        terms={verified}
        payment={'payment' in overrides ? overrides.payment : verified}
        gate={undefined}
        addressRef={null}
        wallets={
          overrides.hasWallet
            ? [
                {
                  family: 'eip155',
                  id: 'injected',
                  name: 'TestMask',
                  preferenceKey: 'testmask',
                  icon: undefined,
                  connection: undefined,
                  provider: { request: () => Promise.resolve(null) },
                  refresh: () => undefined,
                },
              ]
            : []
        }
        isContractBusy={false}
        onSent={() => undefined}
        due={25_000_000n}
        isRemainder={false}
        isChannel={false}
        isPageHeading
        footer={null}
        browseLinkEntries={overrides.browseLinkEntries}
      />,
    );

  it('shows default live-verified EVM browse links on HTTPS mobile without custom entries', () => {
    openOn('phone');
    renderCard();

    const links = screen.getAllByRole('link');
    expect(links.map((el) => el.textContent)).toEqual(['MetaMask', 'Base App', 'Phantom']);
    expect(links[0]?.getAttribute('href')).toBe(`https://link.metamask.io/dapp/pay.zkpay.cc/p/${verified.id}`);
    expect(links[1]?.getAttribute('href')).toBe(
      `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(`https://pay.zkpay.cc/p/${verified.id}`)}`,
    );
    expect(links[2]?.getAttribute('href')).toBe(
      `https://phantom.com/ul/browse/${encodeURIComponent(`https://pay.zkpay.cc/p/${verified.id}`)}?ref=${encodeURIComponent('https://pay.zkpay.cc')}`,
    );
    expect(screen.getByRole('button', { name: 'Copy address' })).toBeDefined();
  });

  it('remembers the tapped browse wallet locally and moves it first on future checkouts', () => {
    openOn('phone');
    const first = renderCard();
    const phantomLink = screen.getByRole('link', { name: 'Phantom' });
    phantomLink.addEventListener('click', (event) => {
      event.preventDefault();
    });
    fireEvent.click(phantomLink);

    expect(localStorage.getItem('zkpay.lastBrowseWallet.eip155')).toBe('phantom-eip155');
    expect(screen.getAllByRole('link').map((el) => el.textContent)).toEqual([
      'Phantom',
      'MetaMask',
      'Base App',
    ]);
    first.unmount();

    renderCard();
    expect(screen.getAllByRole('link').map((el) => el.textContent)).toEqual([
      'Phantom',
      'MetaMask',
      'Base App',
    ]);
  });

  it('filters browse links by CAIP-2 chain when chains are specified', () => {
    openOn('phone');
    const scoped: readonly WalletBrowseEntry[] = [
      ...VERIFIED_ENTRIES,
      {
        id: 'other-chain-evm',
        name: 'OtherChain',
        family: 'eip155',
        chains: ['eip155:97'],
        host: 'link.metamask.io',
        template: 'https://link.metamask.io/dapp/{pageUrlNoScheme}',
        status: 'verified',
        testedAt: '2026-12-31',
      },
    ];
    renderCard({ browseLinkEntries: scoped });
    expect(screen.getAllByRole('link').map((el) => el.textContent)).toEqual(['MetaMask']);
  });

  it('hides browse links on desktop, on http:, before verification (reserving skeleton space), and when a wallet is injected', () => {
    openOn('computer');
    const r1 = renderCard();
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r1.unmount();

    openOn('phone', `http://pay.zkpay.cc/p/${verified.id}`);
    const r2 = renderCard();
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r2.unmount();

    openOn('phone');
    const r3 = renderCard({ payment: undefined });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    expect(screen.queryAllByRole('link')).toEqual([]);
    expect(r3.container.querySelectorAll('[data-pay-control]')).toHaveLength(1);
    expect(r3.container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(2);
    r3.unmount();

    openOn('phone');
    renderCard({ hasWallet: true });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
  });

  it('shows verified family-matching browse links when custom entries are supplied without hiding the address rail', () => {
    openOn('phone');
    renderCard({ browseLinkEntries: VERIFIED_ENTRIES });

    const link = screen.getByRole('link', { name: 'MetaMask' });
    expect(link.getAttribute('href')).toBe(`https://link.metamask.io/dapp/pay.zkpay.cc/p/${verified.id}`);
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'Phantom' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy address' })).toBeDefined();
  });
});
