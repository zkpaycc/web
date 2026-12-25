// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createUiStrings } from '../../i18n/src/messages.ts';
import {
  AddressBlock,
  AppFooter,
  AssetLine,
  Button,
  ForwardPreview,
  KNOWN_STATUSES,
  PaymentDetailsDrawer,
  PaymentQR,
  RpcPicker,
  StateCard,
  StopScreen,
  THEMES,
  Table,
  UI_PACKAGE_NAME,
  UiProvider,
  contrastRatio,
  stateTone,
  useAnnounce,
  type ThemeTokens,
} from './index.ts';

afterEach(() => {
  cleanup();
});

function assertThemeContrast(name: string, t: ThemeTokens): void {
  const textBgs = [t.bg, t.surface, t.surfaceRaised, t.successBg, t.warningBg, t.dangerBg, t.infoBg];
  for (const bg of textBgs) {
    expect(contrastRatio(t.text, bg), `${name}: text on ${bg}`).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(t.textMuted, bg), `${name}: textMuted on ${bg}`).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio(t.onAccent, t.accent), `${name}: onAccent on accent`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.accent, t.bg), `${name}: accent link on bg`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.accent, t.surface), `${name}: accent link on surface`).toBeGreaterThanOrEqual(4.5);

  for (const statusFg of [t.success, t.warning, t.danger, t.info, t.borderStrong, t.focus, t.markLine]) {
    expect(contrastRatio(statusFg, t.bg), `${name}: ${statusFg} on bg`).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(statusFg, t.surface), `${name}: ${statusFg} on surface`).toBeGreaterThanOrEqual(3);
  }

  expect(contrastRatio(t.text, t.markBg), `${name}: text on markBg`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.trustText, t.markBg), `${name}: trustText on markBg`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.markLine, t.trustBg), `${name}: markLine on trustBg`).toBeGreaterThanOrEqual(3);
  expect(contrastRatio(t.qrFg, t.qrBg), `${name}: qrFg on qrBg`).toBeGreaterThanOrEqual(7);

  expect(contrastRatio(t.trustText, t.trustBg), `${name}: trustText on trustBg`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.trustStopText, t.trustStopBg), `${name}: stop text`).toBeGreaterThanOrEqual(4.5);
  expect(contrastRatio(t.trustBandText, t.trustBandBg), `${name}: band text`).toBeGreaterThanOrEqual(4.5);
  for (const trustUi of [t.trustVerified, t.trustUnverified, t.trustStopBg, t.trustBorder]) {
    expect(contrastRatio(trustUi, t.trustBg), `${name}: ${trustUi} on trustBg`).toBeGreaterThanOrEqual(3);
  }
}

describe('@zkpay/ui (DS-01, DS-02, DS-04, D-73, D-172)', () => {
  const strings = createUiStrings('en');

  it('DS-01: every light, dark, and high-contrast token pair meets WCAG 2.2 AA contrast thresholds', () => {
    expect(UI_PACKAGE_NAME).toBe('@zkpay/ui');
    assertThemeContrast('light', THEMES.light);
    assertThemeContrast('dark', THEMES.dark);
    assertThemeContrast('highContrast', THEMES.highContrast);
  });

  it('DS-02: Button defaults to type="button" and StopScreen renders trust alert with no pay controls', () => {
    render(
      <UiProvider strings={strings}>
        <Button>Save</Button>
        <StopScreen heading="Don't pay" body="Address mismatch from Base" />
      </UiProvider>,
    );
    const btn = screen.getByRole('button', { name: 'Save' });
    expect(btn.getAttribute('type')).toBe('button');

    const alert = screen.getByRole('alert');
    expect(alert.getAttribute('data-surface')).toBe('trust');
    expect(alert.textContent).toContain("Don't pay");
  });

  it('DS-04: AddressBlock groups addresses with marked group, leaves NEAR named accounts unbroken, and gates unchecked reveals', () => {
    const evmAddr = '0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0';
    const { container } = render(
      <UiProvider strings={strings}>
        <AddressBlock
          address={evmAddr}
          networkName="Base"
          caseSensitive={false}
          variant="checked"
        />
        <AddressBlock
          address="shop.near"
          networkName="NEAR"
          caseSensitive={false}
          variant="checked"
        />
        <AddressBlock
          address={evmAddr}
          networkName="Ethereum"
          caseSensitive={false}
          variant="unchecked"
          uncheckedNote="Not cross-checked yet"
        />
      </UiProvider>,
    );

    const markedSpans = container.querySelectorAll('.g--marked');
    expect(markedSpans.length).toBe(1);
    expect(container.textContent).toContain('shop.near');
    // Unchecked address stays hidden until explicit tap
    const revealBtn = screen.getByRole('button', { name: strings.revealAddress });
    fireEvent.click(revealBtn);
    expect(container.querySelectorAll('.g--marked').length).toBe(2);
  });

  it('DS-04 & D-172: PaymentQR enforces ECC H for bare addresses, M for URIs, and toggles address-only fallback', () => {
    const uri = 'ethereum:0xA0b1C2d3E4f5A6b7C8d9E0f1A2b3C4d5E6f7A8b9@8453/transfer?address=0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0&uint256=25000000';
    const addr = '0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0';

    const { container } = render(
      <UiProvider strings={strings}>
        <PaymentQR
          request={uri}
          kind="uri"
          fallbackAddress={addr}
          caption="Scan with your wallet. Send 25.00 USDC on Base."
          networkName="Base"
        />
      </UiProvider>,
    );

    const card = container.querySelector('.zk-qr-card');
    expect(card?.getAttribute('data-qr-ecc')).toBe('M');
    expect(Number(card?.getAttribute('data-qr-version'))).toBeLessThanOrEqual(12);

    fireEvent.click(screen.getByRole('button', { name: strings.qrFallbackToggle }));
    expect(card?.getAttribute('data-qr-ecc')).toBe('H');
    expect(card?.textContent).toContain(addr);

    // Oversized QR payload falls back gracefully instead of crashing, and unlisted AssetLine omits duplicate contract/spaces
    cleanup();
    const { container: c2 } = render(
      <UiProvider strings={strings}>
        <PaymentQR
          request={'x'.repeat(10_000)}
          kind="uri"
          caption="Too large"
          networkName="Base"
        />
        <AssetLine
          networkName="Base"
          contractAddress="0x1111111111111111111111111111111111111111"
        />
      </UiProvider>,
    );
    expect(c2.querySelector('.zk-qr-card')?.getAttribute('data-qr-version')).toBe('error');
    expect(c2.textContent).toContain('Unknown token on Base');
    expect(c2.textContent.match(/0x1111\.\.\.1111/g)?.length).toBe(1);
  });

  it('DS-04 & D-98/D-99: StateCard handles all 13 known statuses and falls back safely for unknown statuses', () => {
    for (const s of KNOWN_STATUSES) {
      expect(stateTone(s).known).toBe(true);
    }
    const unknown = stateTone('quantum_settled_v9');
    expect(unknown).toEqual({ tone: 'neutral', icon: 'info', known: false });

    render(
      <UiProvider strings={strings}>
        <StateCard status="quantum_settled_v9" heading="Ignored" />
        <PaymentDetailsDrawer
          open={true}
          onClose={() => {}}
          destination="0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
          destinationCaseSensitive={false}
          networkName="Base"
          id="zkpay1exampleid"
          paymentRef="7W301-Z651K"
          routeVerified={true}
        />
        <ForwardPreview
          destination="0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC"
          networkName="Base"
          lines={[
            {
              assetLabel: 'USDC',
              grossDisplay: '100.00',
              merchantDisplay: '99.50',
              feeDisplay: '0.50',
            },
          ]}
        />
      </UiProvider>,
    );

    expect(screen.getByText(/quantum_settled_v9/)).toBeDefined();
    expect(screen.getByText(strings.destinationDoNotSendNote)).toBeDefined();
    expect(screen.getByText('99.50')).toBeDefined();
  });

  it('PAY-08: StateCard renders localized heading and body from strings.statuses for all 13 D-98 statuses in light and dark themes', () => {
    const arStrings = createUiStrings('ar');

    for (const theme of ['light', 'dark'] as const) {
      document.documentElement.setAttribute('data-theme', theme);
      for (const localeStrings of [strings, arStrings] as const) {
        for (const status of KNOWN_STATUSES) {
          const entry = localeStrings.statuses[status];
          expect(entry).toBeDefined();
          if (entry === undefined) continue;

          const { container, unmount } = render(
            <UiProvider strings={localeStrings}>
              <StateCard status={status} />
            </UiProvider>,
          );

          expect(container.textContent).toContain(entry.heading);
          expect(container.textContent).toContain(entry.happened);
          expect(container.textContent).toContain(entry.safe);
          expect(container.textContent).toContain(entry.now);
          unmount();
        }
      }
    }
    document.documentElement.removeAttribute('data-theme');
  });

  it('PAY-08: LiveRegion announces messages via useAnnounce() politely without moving focus', async () => {
    function AnnounceHarness() {
      const announce = useAnnounce();
      return (
        <Button
          onClick={() => {
            announce('Paid. The full amount is confirmed on the network.');
          }}
        >
          Trigger update
        </Button>
      );
    }

    render(
      <UiProvider strings={strings}>
        <AnnounceHarness />
      </UiProvider>,
    );

    const btn = screen.getByRole('button', { name: 'Trigger update' });
    btn.focus();
    fireEvent.click(btn);

    const liveRegion = screen.getByRole('status');
    expect(liveRegion.getAttribute('aria-live')).toBe('polite');
    await waitFor(() => {
      expect(liveRegion.textContent).toContain('Paid. The full amount is confirmed on the network.');
    });
    expect(document.activeElement).toBe(btn);
  });
});

describe('AppFooter', () => {
  const renderAppFooter = (locale: 'en' | 'ar'): void => {
    render(
      <UiProvider strings={createUiStrings(locale)}>
        <AppFooter />
      </UiProvider>,
    );
  };

  it.each([
    ['en', ['Terms', 'Privacy', 'Support']],
    ['ar', ['الشروط', 'الخصوصية', 'الدعم']],
  ] as const)('leads to the terms, privacy and support pages in %s', (locale, names) => {
    renderAppFooter(locale);

    const links = names.map((name) => screen.getByRole('link', { name: new RegExp(`^${name}`) }));
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://zkpay.cc/terms',
      'https://zkpay.cc/privacy',
      'https://zkpay.cc/support',
    ]);
  });

  it('opens them in a new tab, so that a payer keeps the checkout', () => {
    renderAppFooter('en');

    const links = screen.getAllByRole<HTMLAnchorElement>('link');
    expect(links.map(({ target }) => target)).toEqual(['_blank', '_blank', '_blank']);
  });

  it.each([
    ['en', 'zkpay never asks for your seed phrase.'],
    ['ar', 'لن تطلب منك zkpay أبدًا عبارة الاسترداد السرية.'],
  ] as const)('warns in %s of whoever asks for a seed phrase', (locale, warning) => {
    renderAppFooter(locale);

    expect(screen.getByRole('contentinfo').textContent).toContain(warning);
  });
});

describe('RpcPicker', () => {
  const addCustomSource = (url: string): { readonly onAddCustom: ReturnType<typeof vi.fn> } => {
    const onAddCustom = vi.fn();
    render(
      <RpcPicker networkName="Base" urls={[]} selectedUrl="" onChange={vi.fn()} onAddCustom={onAddCustom} />,
    );
    fireEvent.change(screen.getByLabelText('Custom RPC URL'), { target: { value: url } });
    fireEvent.click(screen.getByRole('button', { name: 'Use custom RPC' }));
    return { onAddCustom };
  };

  it('adds a trimmed http or https URL', () => {
    const { onAddCustom } = addCustomSource(' https://rpc.example.test/key ');

    expect(onAddCustom).toHaveBeenCalledExactlyOnceWith('https://rpc.example.test/key');
  });

  it.each([
    'https://user:pass@rpc.example.test',
    'https://user@rpc.example.test',
    'wss://rpc.example.test',
    'not a url',
  ])('refuses %s with a reason', (url) => {
    const { onAddCustom } = addCustomSource(url);

    expect(onAddCustom).not.toHaveBeenCalled();
    expect(
      screen.getByText('Enter an http:// or https:// RPC URL without a username or password'),
    ).toBeDefined();
  });
});

describe('Table', () => {
  it('has a name and takes the focus, so that a keyboard can scroll a wide one', () => {
    render(
      <Table label="Fees by amount" columns={['Paid', 'Fee']}>
        <tr>
          <td>25</td>
          <td>0.125</td>
        </tr>
      </Table>,
    );

    expect(screen.getByRole('group', { name: 'Fees by amount' }).tabIndex).toBe(0);
    expect(screen.getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual(['Paid', 'Fee']);
    expect(screen.getByRole('cell', { name: '0.125' })).toBeTruthy();
  });
});
