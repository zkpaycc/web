import { expect, type Page } from '@playwright/test';
import { testSite } from '@zkpay/site/browser-tests';
import { doubleLetters, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { CREATE_COMMAND } from '../src/example-payment.ts';
import { site } from '../src/pages.tsx';

const WAYS = [
  { tab: 'By hand', text: 'Enter the address of your own wallet' },
  { tab: 'In code', text: 'curl https://api.zkpay.cc/v2/payments' },
  { tab: 'By an agent', text: 'https://docs.zkpay.cc/llms.txt' },
];

async function chooseWay(page: Page, tab: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: tab }).check();
}

testSite(
  site.pages.map(({ path }) => path),
  WAYS.slice(1).map(({ tab }) => ({ name: `the tab "${tab}"`, show: (page) => chooseWay(page, tab) })),
);

function testWays(): void {
  for (const { tab, text } of WAYS) {
    test(`the tab "${tab}" shows its own way to make a payment, and only that one`, async ({ page }) => {
      await chooseWay(page, tab);
      const card = page.getByRole('region', { name: 'One payment, three ways to make it' });

      await expect(card.getByText(text)).toBeVisible();
      for (const other of WAYS.filter((way) => way.tab !== tab)) {
        await expect(card.getByText(other.text)).toBeHidden();
      }
      await expect(card.getByRole('link', { name: 'Open this payment' })).toBeVisible();
    });
  }
}

testWays();

test.describe('on a phone without JavaScript', () => {
  test.use({ viewport: { width: 360, height: 740 }, javaScriptEnabled: false });
  testWays();
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a phone reads the link from the QR code in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const link = await page.getByRole('link', { name: 'Open this payment' }).getAttribute('href');

    const scanned = await scanQrCode(page.getByRole('img', { name: 'QR code that opens this payment' }));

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

test('the chosen tab can be told from the others in a forced colour scheme', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium forces its colours on a page in a test');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const tab = page.getByRole('radiogroup').locator('label', { hasText: 'By hand' });
  const colours = await tab.evaluate((label) => {
    const { backgroundColor, forcedColorAdjust } = getComputedStyle(label);
    return { ground: backgroundColor, page: getComputedStyle(document.body).backgroundColor, forcedColorAdjust };
  });

  expect(colours.ground).not.toBe(colours.page);
  expect(colours.forcedColorAdjust).toBe('none');
});

test('a reader can copy the request that makes a payment', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await chooseWay(page, 'In code');
  await page.getByRole('button', { name: 'Copy' }).first().click();

  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CREATE_COMMAND);
});

test('no line of code on the front page is cut off on a desktop', async ({ page }) => {
  await page.goto('/');
  const cutOff = await page
    .getByRole('main')
    .locator('pre')
    .evaluateAll((blocks) =>
      blocks.filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth).map(({ textContent }) => textContent),
    );

  expect(cutOff).toEqual([]);
});

test('a short page still ends with the footer at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/404');

  const footer = await page.getByRole('contentinfo').boundingBox();

  expect(footer).not.toBeNull();
  expect(Math.round((footer?.y ?? 0) + (footer?.height ?? 0))).toBe(1400);
});
