import { expect, type Page } from '@playwright/test';
import { englishMessages } from '@zkpay/i18n';
import { findKeyboardProblems, pressTab, test } from '@zkpay/ui/browser-checks';
import { mockNetworks } from './network.ts';
import { PAYMENTS, SCREENS } from './screens.ts';

const { usdc } = PAYMENTS;
const FORWARD_PAGE = { path: `/x/${usdc.id}#area=forward`, title: 'Forward this payment' };

for (const { name, show } of SCREENS) {
  test(`the Tab key reaches every control of ${name}, and shows where it is`, async ({ page }) => {
    await show(page, englishMessages);

    expect(await findKeyboardProblems(page)).toEqual([]);
  });
}

test.describe('the link that skips to the content', () => {
  async function open(page: Page, { path, title }: typeof FORWARD_PAGE): Promise<void> {
    await mockNetworks(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  }

  async function skipToContent(page: Page): Promise<void> {
    await pressTab(page);
    await expect(page.getByRole('link', { name: 'Skip to main content' })).toBeInViewport();
    await page.keyboard.press('Enter');
  }

  for (const screen of [FORWARD_PAGE, { path: `/#/p/${usdc.id}`, title: 'Send 25.00 USDC' }]) {
    test(`keeps "${screen.title}" open, where the next Tab reaches the content`, async ({ page }) => {
      await open(page, screen);
      const address = page.url();

      await skipToContent(page);
      await pressTab(page);

      await expect(page.locator('main :focus')).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1, name: screen.title })).toBeVisible();
      expect(page.url()).toBe(address);
    });
  }

  test('is out of sight until the keyboard reaches it', async ({ page }) => {
    await open(page, FORWARD_PAGE);

    await expect(page.getByRole('link', { name: 'Skip to main content' })).not.toBeInViewport();
  });

  test('shows the content from its top in a small window, without a ring around it', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 180 });
    await open(page, FORWARD_PAGE);

    await skipToContent(page);

    const main = page.locator('main');
    expect((await main.boundingBox())?.y).toBeCloseTo(0, 0);
    await expect(main).toHaveCSS('outline-style', 'none');
  });

  test('lets Tab go on from where the reader clicks later', async ({ page }) => {
    await open(page, FORWARD_PAGE);
    await skipToContent(page);
    await pressTab(page);
    await expect(page.getByRole('link', { name: 'Back to the record' })).toBeFocused();

    await page.getByRole('heading', { name: 'Without a browser wallet' }).click();
    await pressTab(page);

    await expect(page.getByRole('button', { name: 'Copy command' })).toBeFocused();
  });
});

test('a page that the reader opens starts at its top, for the keyboard too', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 500 });
  await mockNetworks(page);
  await page.goto('/x');

  await page.getByRole('link', { name: 'Open merchant mode' }).click();

  await expect(page.getByRole('heading', { level: 1, name: 'Merchant mode' })).toBeInViewport();
  await expect(page.locator('main')).toBeFocused();
  await pressTab(page);
  await expect(page.getByRole('link', { name: 'Leave merchant mode' })).toBeFocused();
});
