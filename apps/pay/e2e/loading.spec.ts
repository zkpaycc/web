import { expect, test, type Page } from '@playwright/test';
import { mockNetworks } from './network.ts';
import { PAYMENTS } from './screens.ts';

const { usdc } = PAYMENTS;
const ARABIC = /\/assets\/messages\.ar-[^/]+\.js$/;
const LATE_PARTS = /\/assets\/(?:CheckoutFooter|Settings|SourcePicker)-[^/]+\.js$/;

const payCard = (page: Page) => page.locator('[data-pay-control]');
const settings = (page: Page) => page.getByRole('button', { name: 'Display settings' });
const solver = (page: Page) => page.getByRole('button', { name: 'Problem with your payment?' });

test.beforeEach(({ page }) => mockNetworks(page));

test('the payment is there before the dialogs have loaded', async ({ page }) => {
  const loaded = Promise.withResolvers<undefined>();
  await page.route(LATE_PARTS, async (route) => {
    await loaded.promise;
    await route.continue();
  });
  await page.goto(`/p/${usdc.id}`, { waitUntil: 'commit' });

  await expect(payCard(page).first()).toBeVisible();
  await expect(settings(page)).toHaveCount(0);

  loaded.resolve(undefined);

  await expect(settings(page)).toBeVisible();
  await expect(solver(page)).toBeVisible();
});

test('a language that does not load leaves the page in the one it has, and can be chosen again', async ({ page }) => {
  const arabic = page.getByRole('radio', { name: 'العربية' });
  await page.route(ARABIC, (route) => route.abort());
  await page.goto(`/p/${usdc.id}`);
  await settings(page).click();

  await arabic.click();

  await expect(page.getByRole('alert')).toHaveText("This language didn't load. Check your connection and try again.");
  await expect(arabic).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.unroute(ARABIC);
  await arabic.click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('says so when the choice of another network source does not load', async ({ page }) => {
  await page.route(/\/assets\/SourcePicker-[^/]+\.js$/, (route) => route.abort());
  await mockNetworks(page, { mode: 'silent' });
  await page.goto(`/p/${usdc.id}`);
  const changeSource = page.getByRole('button', { name: 'Change network source' });
  await expect(changeSource).toBeVisible();
  await expect(page.getByText("This page didn't load completely")).toHaveCount(0);

  await changeSource.click();

  await expect(page.getByText("This page didn't load completely")).toBeVisible();
});

test('dialogs that do not load leave the payment on the page, with a way to try again', async ({ page }) => {
  await page.route(LATE_PARTS, (route) => route.abort());
  await page.goto(`/p/${usdc.id}`);

  await expect(page.getByRole('alert')).toContainText("This page didn't load completely");
  await expect(payCard(page).first()).toBeVisible();

  await page.unroute(LATE_PARTS);
  await page.getByRole('button', { name: 'Load again' }).click();

  await expect(solver(page)).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
