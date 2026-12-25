import { expect } from '@playwright/test';
import { test } from '@zkpay/ui/browser-checks';

test('the footer of a short page is at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 1200 });
  await page.goto('/o');

  const { y = 0, height = 0 } = (await page.getByRole('contentinfo').boundingBox()) ?? {};

  expect(y + height).toBeCloseTo(1200, 0);
});
