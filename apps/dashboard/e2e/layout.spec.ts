import { expect } from '@playwright/test';
import { expectToFitEveryWidth } from '@zkpay/ui/browser-checks';
import { destinationRow } from '../test/payments.ts';
import { test } from './fixtures.ts';
import { SCREENS } from './screens.ts';

for (const { name, show } of SCREENS) {
  test(`everything fits in windows of every width: ${name}`, async ({ page, api, extension }) => {
    await show(page, api, extension.wallet);

    await expectToFitEveryWidth(page);
  });
}

test.describe('no more than one button stands out', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'It is the same in every engine');

  for (const { name, show } of SCREENS) {
    test(`on this screen: ${name}`, async ({ page, api, extension }) => {
      await show(page, api, extension.wallet);

      const dialog = page.getByRole('dialog');
      const layer = (await dialog.count()) > 0 ? dialog : page.getByRole('main');
      const mainButtons = await layer.locator('.bg-primary:is(button, a):visible').allTextContents();

      expect(mainButtons.length, mainButtons.join(', ')).toBeLessThanOrEqual(1);
    });
  }
});

for (const mode of [
  { name: 'live', path: '/' },
  { name: 'test', path: '/test' },
] as const) {
  test(`account, settings and sign-out stay in view at 1280 by 800 (${mode.name} mode)`, async ({
    page,
    api,
    extension,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    api.addMerchant({
      owner: { family: 'eip155', address: extension.wallet.address },
      destinations: [destinationRow()],
    });
    await page.goto(mode.path);
    await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expect(page.getByRole('button', { name: 'Display settings', exact: true })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeInViewport();
  });
}

test('on a phone, the menu opens in a Sheet and closes after picking a page', async ({
  page,
  api,
  extension,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  api.addMerchant({
    owner: { family: 'eip155', address: extension.wallet.address },
    destinations: [destinationRow()],
  });
  await page.goto('/test');
  await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Home, test mode' })).toBeVisible();

  await page.getByRole('button', { name: 'Open menu', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.getByRole('link', { name: 'Payments', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Payments' })).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
});
