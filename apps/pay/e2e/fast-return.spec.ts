import { expect } from '@playwright/test';
import { test } from '@zkpay/ui/browser-checks';
import { paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { mint } from '../test/payments.ts';
import { mockNetworks } from './network.ts';
import { WITH_ZKPAY } from './screens.ts';

test.use({ baseURL: WITH_ZKPAY });

test('one-time Fast Return shows cancel link, positive return state with pause, and printable receipt', async ({
  page,
}) => {
  const minted = await mint({ amount: 25_000_000n });
  const waiting = paymentAnswer(minted, {
    livemode: false,
    return_on: 'detected',
    auto_redirect_seconds: 5,
    redirect_url: 'https://shop.example/thanks',
    cancel_url: 'https://shop.example/cart',
    sequence: 1,
  });
  const network = await mockNetworks(page, { registered: waiting });

  await page.goto(`/p/${minted.id}`);
  await expect(page.getByRole('link', { name: 'Back to shop.example' })).toBeVisible();

  await network.announce({
    ...waiting,
    status: 'seen',
    received: { confirmed: '0', pending: '25000000' },
    transfers: [transferAnswer('25000000', { status: 'detected' })],
    sequence: 2,
  });
  await expect(page.getByRole('heading', { name: 'Payment received' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stay for receipt' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay for receipt' }).click();
  await expect(page.getByRole('link', { name: 'Return to shop.example' })).toBeVisible();

  await network.announce({
    ...waiting,
    status: 'paid',
    amount_status: 'paid',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000', { status: 'confirmed' })],
    sequence: 3,
  });
  await expect(page.getByRole('button', { name: 'View receipt' })).toBeVisible();
  await page.getByRole('button', { name: 'View receipt' }).click();
  await expect(page.locator('[data-receipt-view="true"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Print or save PDF' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download JSON' })).toBeVisible();
});

test('channel checkout keeps compact 3-col KPIs and deposit address above the fold on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const minted = await mint({ amount: null });
  const channel = paymentAnswer(minted, {
    kind: 'per_customer',
    livemode: false,
    amount: null,
    status: 'arrivals',
    received: { confirmed: '10000000', pending: '0' },
    transfers: [transferAnswer('10000000', { status: 'confirmed' })],
    sequence: 1,
  });
  const network = await mockNetworks(page, { registered: channel });

  await page.goto(`/p/${minted.id}`);
  const kpis = page.locator('[data-slot="channel-kpis"]');
  await expect(kpis).toBeVisible();
  const address = page.getByRole('group', { name: /payment address$/ });
  await expect(address).toBeVisible();
  const box = await address.boundingBox();
  expect((box?.y ?? 9999)).toBeLessThan(650);

  await network.announce({
    ...channel,
    received: { confirmed: '10000000', pending: '5000000' },
    transfers: [
      transferAnswer('10000000', { status: 'confirmed', source: 'log:1' }),
      transferAnswer('5000000', { status: 'detected', source: 'log:2', tx_hash: `0x${'ab'.repeat(32)}` }),
    ],
    sequence: 2,
  });
  await expect(page.getByText(/Payment detected: 5\.00 USDC/)).toBeVisible();

  await network.announce({
    ...channel,
    received: { confirmed: '15000000', pending: '0' },
    transfers: [
      transferAnswer('10000000', { status: 'confirmed', source: 'log:1' }),
      transferAnswer('5000000', { status: 'confirmed', source: 'log:2', tx_hash: `0x${'ab'.repeat(32)}` }),
    ],
    sequence: 3,
  });
  await expect(page.getByText(/Payment confirmed: \+5\.00 USDC/)).toBeVisible();
});
