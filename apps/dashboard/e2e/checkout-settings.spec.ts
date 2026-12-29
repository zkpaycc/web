import { expect } from '@playwright/test';
import { actionText } from '../test/fake-texts.ts';
import { destinationRow, MY_ADDRESSES } from '../test/payments.ts';
import { test } from './fixtures.ts';

test('the owner changes the checkout speed and opens the Quickstart for a payment channel', async ({
  page,
  extension,
  api,
}) => {
  api.addMerchant({
    owner: { family: 'eip155', address: extension.wallet.address },
    destinations: [destinationRow()],
  });

  await page.goto('/settings/payments');
  await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Payment settings' })).toBeVisible();
  await page.getByRole('radio', { name: /Fast Return for small stablecoin payments/ }).click();
  await page.getByLabel('Fast Return limit (USD)').fill('75.00');
  await page.getByRole('button', { name: '5s', exact: true }).click();
  await page.getByRole('button', { name: 'Save checkout speed', exact: true }).click();
  await expect(page.getByText(/Saved\. Applies to payments created from now on\./)).toBeVisible();

  await page.getByRole('link', { name: 'Quickstart' }).click();
  await expect(page.getByRole('heading', { name: 'Quickstart' })).toBeVisible();
  await expect(page.getByText(/ZKPAY_MERCHANT_ID=/)).toBeVisible();
  await page.getByRole('button', { name: 'Payment channel' }).click();
  await page.getByRole('button', { name: 'Express' }).click();
  await expect(page.getByText(/getOrCreateChannel/)).toBeVisible();
});

test('the owner creates a payment channel for a customer and gets the code to embed it', async ({
  page,
  extension,
  api,
  baseURL,
}) => {
  const merchant = api.addMerchant({
    owner: { family: 'eip155', address: extension.wallet.address },
    destinations: [],
  });
  const signedText = actionText(
    'destination.set',
    { family: 'eip155', destination: MY_ADDRESSES.eip155 },
    {
      destination: () => {
        throw new Error('Unexpected destination lookup');
      },
      teamWallet: () => {
        throw new Error('Unexpected team wallet lookup');
      },
    },
    { id: merchant.id, display_name: merchant.displayName },
    { origin: baseURL ?? '', nonce: 'b2'.repeat(48), issuedAt: '2026-12-01T10:00:00Z' },
  );
  const ownerSignature = await extension.wallet.signInAdvance(signedText);
  merchant.destinations.push(
    destinationRow('eip155', {
      owner_signature: ownerSignature,
      signed_text: signedText,
      signed_by: `eip155:1:${extension.wallet.address.toLowerCase()}`,
    }),
  );

  await page.goto('/test/payments/new');
  await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();

  await page.getByRole('radio', { name: /^Payment channel/ }).click();
  await page.getByLabel('Customer reference (optional)').fill('alice');
  await page.getByRole('button', { name: 'Create payment channel', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Share your payment link' })).toBeVisible();
  await page.getByText('Embed in your app').click();
  await expect(page.getByText(/<zkpay-channel payment-id=/)).toBeVisible();
});
