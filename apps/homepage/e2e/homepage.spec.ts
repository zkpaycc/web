import { expect, type Page } from '@playwright/test';
import { testSite } from '@zkpay/site/browser-tests';
import { doubleLetters, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { site } from '../src/pages.tsx';

const MODES = [
  { tab: 'One-time checkout', text: 'Fast Return on detection' },
  { tab: 'Payment channel', text: 'Permanent deposit channel' },
];

async function chooseMode(page: Page, tab: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: tab }).check();
}

testSite(
  site.pages.map(({ path }) => path),
  [
    { name: 'the tab "Payment channel"', show: (page) => chooseMode(page, 'Payment channel') },
    {
      name: 'the demo store tab',
      show: async (page) => {
        await page.goto('/demo');
        await expect(page.getByRole('tab', { name: 'Online store (one-time)' })).toBeVisible();
      },
    },
  ],
);

function testShowcase(): void {
  for (const { tab, text } of MODES) {
    test(`the tab "${tab}" shows its preview, and only that one`, async ({ page }) => {
      await chooseMode(page, tab);
      const card = page.getByRole('region', { name: 'One checkout, two ways to accept money' });

      await expect(card.getByText(text)).toBeVisible();
      for (const other of MODES.filter((mode) => mode.tab !== tab)) {
        await expect(card.getByText(other.text)).toBeHidden();
      }
    });
  }
}

testShowcase();

test.describe('on a phone without JavaScript', () => {
  test.use({ viewport: { width: 360, height: 740 }, javaScriptEnabled: false });
  testShowcase();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a phone reads the link from the QR code in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const link = await page.getByRole('link', { name: 'Open example checkout' }).getAttribute('href');

    const scanned = await scanQrCode(page.getByRole('img', { name: 'QR code that opens the example checkout' }));

    expect(scanned).toBe(link?.toUpperCase());
  });
}

test('a laptop with letters twice as large gets the menu button, not a squeezed row of links', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only in Chromium the breakpoints follow the size of the letters');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Menu' });
  await expect(menuButton).toBeHidden();

  await doubleLetters(page);

  await expect(menuButton).toBeVisible();
});

test('the front page has no walls of code and /demo makes zero external requests on load', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      external.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.getByRole('main').locator('pre')).toHaveCount(0);
  expect(external).toEqual([]);

  await page.goto('/demo');
  await expect(page.getByRole('tab', { name: 'Online store (one-time)' })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Exchange / app (payment channel)' })).toBeVisible();
  await page.getByRole('tab', { name: 'Exchange / app (payment channel)' }).click();
  await expect(page.getByRole('button', { name: 'Generate deposit channel' })).toBeVisible();
  expect(external).toEqual([]);
});

test('a short page still ends with the footer at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/404');

  const footer = await page.getByRole('contentinfo').boundingBox();

  expect(footer).not.toBeNull();
  expect(Math.round((footer?.y ?? 0) + (footer?.height ?? 0))).toBe(1400);
});
