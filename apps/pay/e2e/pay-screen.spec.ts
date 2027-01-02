import { expect, type Locator, type Page } from '@playwright/test';
import { measureLayoutShift, test } from '@zkpay/ui/browser-checks';
import { readPaymentTerms } from '../src/pipeline.ts';
import { SEEN, paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { BSC, mint } from '../test/payments.ts';
import { mockNetworks } from './network.ts';
import { PAYMENTS, PHONE, WITH_ZKPAY, button, qrCode, shownAddress } from './screens.ts';
import { installWallet } from './wallet.ts';

const { usdc } = PAYMENTS;
const LAPTOP = { width: 1280, height: 800 };
const SECURE = 'https://pay.example';
const ONLY_CHROMIUM = 'Only Chromium measures layout shifts';

const statusLine = (page: Page): Locator => page.locator('[data-slot="status-line"]');
const balanceWarning = (page: Page): Locator =>
  page.getByRole('region', { name: 'Pay with your wallet' }).getByText('Your wallet holds only 0.00 USDC.');
const waiting = (page: Page): Locator => page.getByText('Waiting for your payment');

async function bottomOf(element: Locator): Promise<number> {
  const { y = 0, height = 0 } = (await element.boundingBox()) ?? {};
  return y + height;
}

async function expectAllOnLaptopScreen(page: Page): Promise<void> {
  for (const part of [shownAddress(page), qrCode(page), statusLine(page)]) {
    expect(await bottomOf(part)).toBeLessThanOrEqual(LAPTOP.height);
  }
}

async function serveSecurely(page: Page): Promise<void> {
  await page.route(`${SECURE}/**`, async (route) => {
    const url = route.request().url().replace(SECURE, 'http://127.0.0.1:4173');
    await route.fulfill({ response: await route.fetch({ url }) });
  });
}

async function expectNothingMovesWhileLoading(page: Page, url: string): Promise<void> {
  const readShift = await measureLayoutShift(page);
  await page.goto(url);
  await expect(waiting(page)).toBeVisible();

  const { score, moved } = await readShift();
  expect(score, moved.join('\n')).toBeLessThan(0.001);
}

test.describe('on a laptop', () => {
  test.use({ viewport: LAPTOP });

  test('the address, the QR code and the status fit on the screen', async ({ page }) => {
    await mockNetworks(page);
    await page.goto(`/p/${usdc.id}`);
    await expect(waiting(page)).toBeVisible();

    await expectAllOnLaptopScreen(page);
  });

  test('they also fit with a wallet, whose button has the reason right under it why it would fail', async ({ page }) => {
    await installWallet(page, 'TestMask');
    await mockNetworks(page, { balance: 0n });
    await page.goto(`/p/${usdc.id}`);
    const pay = button(page, 'Pay 25.00 USDC with TestMask');
    const warning = balanceWarning(page);
    await expect(warning).toBeVisible();
    await expect(waiting(page)).toBeVisible();

    expect((await bottomOf(warning)) - (await bottomOf(pay))).toBeLessThan(80);
    await expectAllOnLaptopScreen(page);
  });

  test('they also fit when the network has a long name and a shop waits for the payer', async ({ page }) => {
    const payment = await mint({ network: BSC, amount: 25n * 10n ** 18n });
    const reading = readPaymentTerms(payment.id);
    if (!reading.ok) throw new Error(reading.stop.kind);
    const { display, destination } = reading.terms;
    await installWallet(page, 'TestMask', { chainId: 56 });
    await mockNetworks(page, {
      balance: 0n,
      registered: paymentAnswer(payment, {
        network: display.caip2,
        asset: display.caip19,
        destination: `${display.caip2}:${destination}`,
        cancel_url: 'https://shop.example/cart',
      }),
    });
    await page.goto(`${WITH_ZKPAY}/p/${payment.id}`);
    await expect(page.getByRole('link', { name: 'Back to shop.example' })).toBeVisible();
    await expect(balanceWarning(page)).toBeVisible();

    await expectAllOnLaptopScreen(page);
  });

  test('nothing moves when the copy button of a network with a long name takes its place', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', ONLY_CHROMIUM);
    const { id } = await mint({ network: BSC });
    await installWallet(page, 'TestMask');
    await mockNetworks(page);

    await expectNothingMovesWhileLoading(page, `/p/${id}`);
  });
});

test('a narrow window on a computer shows the code that a phone opens', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 760 });
  await mockNetworks(page);
  await page.goto(`/p/${usdc.id}`);

  await expect(qrCode(page)).toBeVisible();
  await expect(button(page, 'On phone')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'QR code for another device')).toHaveCount(0);
});

test.describe('on a phone', () => {
  test.use(PHONE);

  test('the page is short: wallet apps in one row, and a folded QR code for another device', async ({ page }) => {
    await mockNetworks(page);
    await serveSecurely(page);
    await page.goto(`${SECURE}/p/${usdc.id}`);
    await expect(waiting(page)).toBeVisible();

    const apps = page.getByRole('region', { name: 'Open in a wallet app' }).getByRole('link');
    await expect(apps).toHaveText(['MetaMask', 'Base App', 'Phantom']);
    const boxes = await apps.evaluateAll((links) => links.map((link) => link.getBoundingClientRect().toJSON() as DOMRect));
    expect(new Set(boxes.map(({ y }) => y)).size).toBe(1);
    for (const { height } of boxes) expect(height).toBeGreaterThanOrEqual(44);

    await expect(qrCode(page)).toBeHidden();
    await expect(button(page, 'QR code for another device')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(1_250);
  });

  test('nothing moves when the wallet apps take the place of their placeholders', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', ONLY_CHROMIUM);
    await mockNetworks(page);
    await serveSecurely(page);

    await expectNothingMovesWhileLoading(page, `${SECURE}/p/${usdc.id}`);
  });

  test('news comes into view for a payer who has scrolled down, and the focus stays', async ({ page }) => {
    const registered = paymentAnswer(usdc);
    const { announce } = await mockNetworks(page, { registered });
    await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
    const problem = button(page, 'Problem with your payment?');
    await problem.focus();
    await expect(page.getByRole('heading', { level: 1 })).not.toBeInViewport();

    await announce({ ...registered, ...SEEN, sequence: 2 });

    await expect(page.getByRole('heading', { name: 'We see your payment: 25.00 USDC' })).toBeInViewport();
    await expect(problem).toBeFocused();
  });

  test('a second part of the payment comes into view too', async ({ page }) => {
    const registered = paymentAnswer(usdc);
    const { announce } = await mockNetworks(page, { registered });
    const partly = (amount: string) => ({
      ...registered,
      status: 'partial' as const,
      amount_status: 'partial' as const,
      received: { confirmed: amount, pending: '0' },
      transfers: [transferAnswer(amount)],
    });
    await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
    await expect(waiting(page)).toBeVisible();
    await announce({ ...partly('5000000'), sequence: 2 });
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeInViewport();
    await button(page, 'Problem with your payment?').focus();
    await expect(heading).not.toBeInViewport();

    await announce({ ...partly('10000000'), sequence: 3 });

    await expect(heading).toBeInViewport();
  });
});
