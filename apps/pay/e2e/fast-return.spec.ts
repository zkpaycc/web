import { expect } from '@playwright/test';
import { test } from '@zkpay/ui/browser-checks';
import { SEEN, paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { mint } from '../test/payments.ts';
import { mockNetworks } from './network.ts';
import { WITH_ZKPAY } from './screens.ts';

test.use({ baseURL: WITH_ZKPAY });

test('a checkout with Fast Return links back to the shop, offers to stay and ends with a receipt', async ({
  page,
}) => {
  const minted = await mint({ amount: 25_000_000n });
  const waiting = paymentAnswer(minted, {
    livemode: false,
    return_on: 'detected',
    auto_redirect_seconds: 60,
    redirect_url: 'https://shop.example/thanks',
    cancel_url: 'https://shop.example/cart',
    sequence: 1,
  });
  const network = await mockNetworks(page, { registered: waiting });

  await page.goto(`/p/${minted.id}`);
  await expect(page.getByRole('link', { name: 'Back to shop.example' })).toBeVisible();

  await network.announce({ ...waiting, ...SEEN, sequence: 2 });
  await expect(page.getByRole('heading', { name: 'Payment received' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Stay here' })).toBeVisible();
  await page.getByRole('button', { name: 'Stay here' }).click();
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

test('the bar of a confirmed payment fills once, and not again after a look at the receipt', async ({ page }) => {
  await page.addInitScript(() => {
    const filled = Object.assign(window, { filled: 0 });
    document.addEventListener('animationstart', ({ animationName }) => {
      if (animationName === 'fill') filled.filled += 1;
    });
  });
  const timesFilled = (): Promise<number> => page.evaluate(() => (window as unknown as { filled: number }).filled);
  const waiting = paymentAnswer(await mint(), { sequence: 1 });
  const network = await mockNetworks(page, { registered: waiting });
  await page.goto(`/p/${waiting.id}`);
  await expect(page.getByText('Waiting for your payment')).toBeVisible();

  await network.announce({ ...waiting, ...SEEN, sequence: 2 });
  await expect(page.getByRole('heading', { name: 'We see your payment: 25.00 USDC' })).toBeVisible();
  await network.announce({
    ...waiting,
    status: 'paid',
    amount_status: 'paid',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000')],
    sequence: 3,
  });
  await expect.poll(timesFilled).toBe(1);

  await page.getByRole('button', { name: 'View receipt' }).click();
  await page.getByRole('button', { name: 'Back to payment' }).click();
  await expect(page.getByRole('heading', { name: 'Paid in full' })).toBeVisible();
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)));

  expect(await timesFilled()).toBe(1);
});

test('a channel on a phone shows its address without scrolling, and tells of each new payment', async ({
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
