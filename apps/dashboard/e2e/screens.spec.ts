import { expect } from '@playwright/test';
import { checkScreen } from '@zkpay/ui/browser-checks';
import { destinationRow } from '../test/payments.ts';
import { test } from './fixtures.ts';
import { SCREENS } from './screens.ts';

for (const { name, show } of SCREENS) {
  test(name, async ({ page, api, extension }) => {
    await show(page, api, extension.wallet);
    await checkScreen(page, { singlePrimaryAction: true });
  });
}

test('shell keeps controls in view on desktop in live and test mode and uses a closing Sheet on a phone', async ({
  page,
  api,
  extension,
}) => {
  api.addMerchant({
    owner: { family: 'eip155', address: extension.wallet.address },
    destinations: [destinationRow()],
  });

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Display settings', exact: true })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeInViewport();

  await page.goto('/test');
  await expect(page.getByRole('heading', { level: 1, name: 'Home, test mode' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Display settings', exact: true })).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeInViewport();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('link', { name: 'Payments', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});
