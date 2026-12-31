// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, afterEach, describe, expect, it, vi } from 'vitest';
import type { WalletBrowseEntry } from '@zkpay/wallets';
import { evmNetworkOf, mint } from '../../test/payments.ts';
import { renderScreen } from '../../test/render.tsx';
import { runPaymentPipeline, type VerifiedPayment } from '../pipeline.ts';
import { RequestCode } from '../components/RequestCode.tsx';
import { PayCard } from './PayCard.tsx';
import { MobileWalletLinks } from '../wallets/MobileWalletLinks.tsx';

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

describe('RequestCode phone QR toggle', () => {
  const originalLocation = window.location;

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: originalLocation, configurable: true });
  });

  it('defaults to the wallet QR, switches to the uppercase phone checkout link, and switches back', async () => {
    const minted = await mint();
    const result = await runPaymentPipeline(minted.id, {
      openReader: () => evmNetworkOf(minted),
      fetchFn: vi.fn<typeof fetch>(),
    });
    expect(result.ok).toBe(true);
    const verified = result as VerifiedPayment;

    Object.defineProperty(window, 'location', {
      value: {
        protocol: 'https:',
        origin: 'https://pay.zkpay.cc',
        pathname: `/p/${minted.id}`,
        href: `https://pay.zkpay.cc/p/${minted.id}`,
        hash: '',
      },
      configurable: true,
    });

    renderScreen(<RequestCode terms={verified} payment={verified} amount={25_000_000n} />);

    expect(screen.getByRole('button', { name: 'Wallet QR' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'On phone' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByText(/^ethereum:/)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'On phone' }));
    expect(screen.getByRole('button', { name: 'On phone' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText(`HTTPS://PAY.ZKPAY.CC/P/${minted.id.toUpperCase()}`)).toBeDefined();

    fireEvent.click(screen.getByRole('button', { name: 'Wallet QR' }));
    expect(screen.getByText(/^ethereum:/)).toBeDefined();
  });

  it('hides the phone toggle on file: mirrors', async () => {
    const minted = await mint();
    const result = await runPaymentPipeline(minted.id, {
      openReader: () => evmNetworkOf(minted),
      fetchFn: vi.fn<typeof fetch>(),
    });
    expect(result.ok).toBe(true);
    const verified = result as VerifiedPayment;

    Object.defineProperty(window, 'location', {
      value: {
        protocol: 'file:',
        origin: 'null',
        pathname: '/index.html',
        href: `file:///index.html#/p/${minted.id}`,
        hash: `#/p/${minted.id}`,
      },
      configurable: true,
    });

    renderScreen(<RequestCode terms={verified} payment={verified} amount={25_000_000n} />);
    expect(screen.queryByRole('group', { name: 'QR code type' })).toBeNull();
  });
});

describe('MobileWalletLinks and PayCard gating', () => {
  const originalLocation = window.location;
  const originalUa = navigator.userAgent;
  let verified: VerifiedPayment;

  beforeAll(async () => {
    const minted = await mint();
    const result = await runPaymentPipeline(minted.id, {
      openReader: () => evmNetworkOf(minted),
      fetchFn: vi.fn<typeof fetch>(),
    });
    if (!result.ok) throw new Error('expected verified fixture');
    verified = result;
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', { value: originalLocation, configurable: true });
    Object.defineProperty(navigator, 'userAgent', { value: originalUa, configurable: true });
  });

  const setEnv = (href: string, userAgent: string) => {
    const parsed = new URL(href);
    Object.defineProperty(window, 'location', {
      value: {
        protocol: parsed.protocol,
        origin: parsed.origin,
        pathname: parsed.pathname,
        href: parsed.href,
        hash: parsed.hash,
      },
      configurable: true,
    });
    Object.defineProperty(navigator, 'userAgent', { value: userAgent, configurable: true });
  };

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

  it('hides browse links by default, on desktop, on http:, before verification, and when a wallet is injected', () => {
    setEnv(`https://pay.zkpay.cc/p/${verified.id}`, MOBILE_UA);
    const r1 = renderCard();
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r1.unmount();

    setEnv(`https://pay.zkpay.cc/p/${verified.id}`, DESKTOP_UA);
    const r2 = renderCard({ browseLinkEntries: VERIFIED_ENTRIES });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r2.unmount();

    setEnv(`http://pay.zkpay.cc/p/${verified.id}`, MOBILE_UA);
    const r3 = renderCard({ browseLinkEntries: VERIFIED_ENTRIES });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r3.unmount();

    setEnv(`https://pay.zkpay.cc/p/${verified.id}`, MOBILE_UA);
    const r4 = renderCard({ payment: undefined, browseLinkEntries: VERIFIED_ENTRIES });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    r4.unmount();

    setEnv(`https://pay.zkpay.cc/p/${verified.id}`, MOBILE_UA);
    renderCard({ hasWallet: true, browseLinkEntries: VERIFIED_ENTRIES });
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
  });

  it('shows verified family-matching browse links on HTTPS mobile without hiding the address rail', () => {
    setEnv(`https://pay.zkpay.cc/p/${verified.id}`, MOBILE_UA);
    renderCard({ browseLinkEntries: VERIFIED_ENTRIES });

    const link = screen.getByRole('link', { name: 'MetaMask' });
    expect(link.getAttribute('href')).toBe(`https://link.metamask.io/dapp/pay.zkpay.cc/p/${verified.id}`);
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'Phantom' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Copy Base address' })).toBeDefined();
  });

  it('renders nothing when links array is empty', () => {
    renderScreen(<MobileWalletLinks links={[]} />);
    expect(screen.queryByRole('region', { name: 'Open in a wallet app' })).toBeNull();
    expect(screen.queryAllByRole('link')).toEqual([]);
  });
});
