import { expect, type Page } from '@playwright/test';
import { testSite } from '@zkpay/site/browser-tests';
import { measureLayoutShift, test } from '@zkpay/ui/browser-checks';
import { readGuides } from '../src/guides.ts';
import { failApiDocument, serveApiDocument } from './api-document.ts';

const LIST_PAYMENTS = '/api#get-v2-payments';

async function search(page: Page, words: string): Promise<void> {
  await serveApiDocument(page);
  await page.getByRole('button', { name: 'Search the docs' }).click();
  await page.getByRole('combobox').fill(words);
  await expect(page.getByRole('option').first()).toBeVisible();
}

async function openReference(page: Page, path: string): Promise<void> {
  await serveApiDocument(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { name: 'List payments' })).toBeVisible();
}

testSite(
  ['/', ...readGuides().map((guide) => guide.path)],
  [
    { name: 'the API reference', show: (page) => openReference(page, '/api') },
    { name: 'one route of the API reference', show: (page) => openReference(page, LIST_PAYMENTS) },
    { name: 'the search', show: async (page) => { await page.goto('/webhooks'); await search(page, 'signature'); } },
    {
      name: 'the API reference that cannot load',
      show: async (page) => {
        await failApiDocument(page);
        await page.goto('/api');
        await expect(page.getByRole('alert')).toBeVisible();
      },
    },
  ],
);

test('a reader can copy a sample', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy', exact: true }).first().click();

  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(
    /^curl https:\/\/api\.zkpay\.cc\/v2\/payments [\s\S]*\}'$/,
  );
});

test('a sample still reads from left to right when a browser translates the page into Arabic', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });

  await expect(page.locator('[data-slot="code-block"] code').first()).toHaveCSS('direction', 'ltr');
});

for (const { device, ...viewport } of [
  { device: 'a phone', width: 375, height: 740 },
  { device: 'a desktop', width: 1280, height: 800 },
]) {
  test.describe(`on ${device}`, () => {
    test.use({ viewport });

    test('the list of sections leads to a section, and nothing covers its heading', async ({ page }) => {
      await page.goto('/webhooks');
      const contents = page.getByText('On this page').locator('visible=true');
      if (device === 'a phone') await contents.click();
      await page.getByRole('navigation', { name: 'On this page' }).getByRole('link', { name: 'Retries' }).click();

      const heading = page.getByRole('heading', { name: 'Retries' });
      await expect(heading).toBeInViewport();
      const isOnTop = await heading.evaluate((element) => {
        const { left, top } = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(left + 1, top + 1));
      });
      expect(isOnTop).toBe(true);
    });

    test('nothing moves while the API reference loads', async ({ page, browserName }) => {
      test.skip(browserName !== 'chromium', 'Only Chromium measures it');
      const readShift = await measureLayoutShift(page);
      await openReference(page, '/api');

      const { score, moved } = await readShift();
      expect(score, moved.join('\n')).toBeLessThan(0.05);
    });
  });
}

test('a link to a route shows that route', async ({ page }) => {
  await openReference(page, '/api#post-v2-payments');

  await expect(page.getByRole('heading', { name: 'Create a payment' })).toBeInViewport();
});

test('the search finds a guide and a route, and is used without a mouse', async ({ page }) => {
  await serveApiDocument(page);
  await page.goto('/');
  await page.keyboard.press('/');
  await page.getByRole('combobox').fill('list payments');
  await expect(page.getByRole('option', { name: /List payments/ })).toBeVisible();

  await page.getByRole('combobox').fill('held');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL('/payment-statuses#when-the-money-is-held');
});

test('the language of a sample stays chosen on the next page', async ({ page }) => {
  await page.goto('/quickstart');
  await page.getByRole('radio', { name: 'TypeScript' }).first().check();
  await expect(page.getByRole('radio', { name: 'TypeScript', checked: true })).toHaveCount(2);
  await expect(page.getByText('curl https://api.zkpay.cc/v2/payments \\')).toBeHidden();

  await page.goto('/amounts');

  await expect(page.getByRole('radio', { name: 'TypeScript' }).first()).toBeChecked();
});

test('the theme that a reader chose is there before the next page is drawn', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch between light and dark' }).click();
  await page.goto('/webhooks', { waitUntil: 'commit' });
  await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a reader can copy a whole page as Markdown', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/webhooks');
  await page.getByRole('button', { name: 'Copy page' }).click();

  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^# Receive webhooks\n/);
});
