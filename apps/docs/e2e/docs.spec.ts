import { expect, test } from '@playwright/test';
import { expectAccessible, testPages } from '@zkpay/site/browser-tests';
import { readGuides } from '../src/guides.ts';

const PAYMENT = {
  type: 'object',
  properties: {
    deposit_address: { type: 'string', example: `0x${'ab12'.repeat(16)}` },
    settlement_status: { type: 'string', description: 'Such as 10000000000000000000' },
  },
};

testPages(readGuides().map((guide) => guide.path));

test.describe('on a phone without JavaScript', () => {
  test.use({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });

  test('the menu stays out of the way until it is opened', async ({ page }) => {
    await page.goto('/webhooks');
    const link = page.getByRole('link', { name: 'Amounts and networks' });
    await expect(link).toBeHidden();

    await page.getByRole('button', { name: 'Menu' }).click();
    await link.click();

    await expect(page).toHaveURL('/amounts');
  });
});

test('a reader can copy a sample', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('button', { name: 'Copy' }).first().click();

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

  await expect(page.locator('.site-code code').first()).toHaveCSS('direction', 'ltr');
});

test('the API reference on a phone is drawn from the document that the API serves', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route('https://api.zkpay.cc/v2/openapi.json', (route) =>
    route.fulfill({
      json: {
        openapi: '3.1.0',
        info: { title: 'zkpay API' },
        paths: {
          '/v2/payments': {
            get: {
              summary: 'List payments',
              tags: ['Payments'],
              parameters: [
                {
                  name: 'limit',
                  in: 'query',
                  description: 'See https://docs.zkpay.cc/api-basics.',
                  schema: { type: 'integer' },
                },
              ],
              responses: {
                '200': { content: { 'application/json': { schema: PAYMENT } } },
              },
            },
          },
        },
      },
    }),
  );
  await page.goto('/api');

  await page.getByText('List payments').click();
  await expect(page.getByRole('cell', { name: 'limit' })).toBeVisible();
  const brokenNames = await page
    .locator('.docs-operation[open] td:first-child code')
    .evaluateAll((names) => names.filter((name) => name.getClientRects().length > 1).map((name) => name.textContent));
  expect(brokenNames).toEqual([]);
  const sidewaysScroll = await page
    .locator('.docs-operation[open] .zk-table-wrap')
    .evaluateAll((tables) => tables.map((table) => table.scrollWidth - table.clientWidth));
  expect(sidewaysScroll).toEqual(sidewaysScroll.map(() => 0));
  await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
  await expectAccessible(page);
});

test.describe('on a phone with letters twice as large', () => {
  test.use({ viewport: { width: 320, height: 740 } });

  test.beforeEach(async ({ page }) => {
    const devtools = await page.context().newCDPSession(page);
    await devtools.send('Page.setFontSizes', { fontSizes: { standard: 32 } });
  });

  test('the API reference fits when it cannot load', async ({ page }) => {
    await page.route('https://api.zkpay.cc/v2/openapi.json', (route) => route.abort());
    await page.goto('/api');
    await expect(page.getByRole('alert')).toBeVisible();

    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
    ).toBe(0);
  });

  test('the menu opens below its button', async ({ page }) => {
    await page.goto('/webhooks');
    const button = page.getByRole('button', { name: 'Menu' });
    await button.click();

    const buttonBox = await button.boundingBox();
    const menuBox = await page.locator('#menu').boundingBox();
    expect(menuBox?.y).toBeGreaterThanOrEqual((buttonBox?.y ?? 0) + (buttonBox?.height ?? 0));
  });
});
