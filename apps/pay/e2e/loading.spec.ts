import { expect, test, type Page } from '@playwright/test';
import { mockNetworks } from './network.ts';
import { PAYMENTS } from './screens.ts';

const { usdc } = PAYMENTS;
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
