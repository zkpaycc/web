import { expect } from '@playwright/test';
import { decodeId } from '@zkpay/core';
import { scanQrCode, test } from '@zkpay/ui/browser-checks';
import { MERCHANT } from '../test/payments.ts';
import { mockNetworks } from './network.ts';

test('a new link is in view on a phone, although its form ended further down', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 620 });
  await mockNetworks(page);
  await page.goto('/new');
  await page.getByRole('textbox', { name: 'Your address' }).fill(MERCHANT);

  await page.getByRole('button', { name: 'Create payment link' }).click();

  await expect(page.getByRole('heading', { name: 'Your payment link is ready' })).toBeInViewport();
});

test('the QR code of a new link opens a checkout that asks for what the merchant entered', async ({ page }) => {
  const { zkpayRequests } = await mockNetworks(page);
  await page.goto('/new');

  await page.getByRole('combobox', { name: 'Network' }).selectOption('Base Sepolia (test network)');
  await page.getByRole('textbox', { name: 'Amount (optional)' }).fill('12.5');
  await page.getByRole('textbox', { name: 'Your address' }).fill(MERCHANT);
  await page.getByRole('button', { name: 'Create payment link' }).click();

  await expect(page.getByRole('heading', { name: 'Your payment link is ready' })).toBeFocused();
  const address = await page.locator('[data-slot="address-groups"]').textContent();
  const link = await scanQrCode(page.getByRole('img', { name: 'The payment link as a QR code' }));

  await page.goto(link ?? '');
  await expect(page.getByRole('heading', { level: 1, name: 'Send 12.50 USDC' })).toBeVisible();
  await expect(page.locator('[data-slot="address-groups"]')).toHaveText(address ?? '');
  await page.getByRole('button', { name: 'Payment details' }).click();
  await expect(page.getByRole('dialog').getByRole('group', { name: "Recipient's address" })).toContainText(MERCHANT);

  const { terms } = decodeId(new URL(page.url()).pathname.replace('/p/', ''));
  expect(terms.amount).toBe(12_500_000n);
  expect(zkpayRequests).toEqual([]);
});
