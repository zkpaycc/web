import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, type BrowserContext, type Page } from '@playwright/test';
import { test } from '@zkpay/ui/browser-checks';
import type { Payment } from '@zkpay/sdk';
import { SEEN, paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { mint } from '../test/payments.ts';
import { mockNetworks, type MockedNetworks } from './network.ts';
import { WITH_ZKPAY } from './screens.ts';

const SHOP = 'https://shop.example';
const SECONDS = 2;

const PAID: Partial<Payment> = {
  status: 'paid',
  amount_status: 'paid',
  received: { confirmed: '25000000', pending: '0' },
  transfers: [transferAnswer('25000000')],
  sequence: 3,
};

const payment = await mint();
const waiting = paymentAnswer(payment, {
  auto_redirect_seconds: SECONDS,
  redirect_url: `${SHOP}/thanks`,
  cancel_url: `${SHOP}/cart`,
});
const channel = await mint({ amount: null });
const waitingChannel = paymentAnswer(channel, { kind: 'per_customer', amount: null });

const shopPage = (checkoutUrl: string): string => `
  <title>Shop</title>
  <button onclick="window.open('${checkoutUrl}#mode=popup&opener=${encodeURIComponent(SHOP)}', 'zkpay', 'popup,width=800,height=760')">Pay</button>
  <button onclick="window.open('${WITH_ZKPAY}/p/opening#mode=popup', 'zkpay', 'popup,width=800,height=760')">Order first</button>
  <script>
    window.heard = [];
    addEventListener('message', ({ data }) => heard.push(data.type.split(':').at(-1) + ' ' + data.status));
  </script>`;

async function visitShop(
  context: BrowserContext,
  registered: Payment,
): Promise<{ readonly networks: MockedNetworks; readonly shop: Page }> {
  const networks = await mockNetworks(context, { registered });
  await context.route(`${SHOP}/**`, (route) =>
    route.fulfill({ contentType: 'text/html', body: shopPage(`${WITH_ZKPAY}/p/${registered.id}`) }),
  );
  const shop = await context.newPage();
  await shop.goto(`${SHOP}/cart`);
  return { networks, shop };
}

async function openPopup(shop: Page): Promise<Page> {
  const [popup] = await Promise.all([shop.waitForEvent('popup'), shop.getByRole('button', { name: 'Pay' }).click()]);
  return popup;
}

async function leaveBy(popup: Page, name: string): Promise<void> {
  const button = popup.getByRole('button', { name });
  await expect(button).toBeVisible();
  const closed = popup.waitForEvent('close');
  // The window can close before the click has ended, which only the browser driver takes for a failure.
  void button.click().catch(() => undefined);
  await closed;
}

const heardAt = (shop: Page): Promise<readonly string[]> =>
  shop.evaluate(() => (window as unknown as { heard: readonly string[] }).heard);

test('a payer returns to the shop once, and can come back to the receipt', async ({ context }) => {
  const registered = { ...waiting };
  const { networks, shop: page } = await visitShop(context, registered);
  await page.goto(`${WITH_ZKPAY}/p/${payment.id}`);
  await expect(page.getByText('Waiting for your payment')).toBeVisible();

  Object.assign(registered, PAID);
  await networks.announce(registered);
  await expect(page.getByText(/^Returning to shop\.example in/)).toBeVisible();
  await page.waitForURL(`${SHOP}/thanks`);

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Paid in full' })).toBeVisible();
  await page.waitForTimeout((SECONDS + 1) * 1_000);
  await expect(page.getByRole('link', { name: 'Return to shop.example' })).toBeVisible();
});

test('a popup tells the shop how the payment goes, and closes itself once it is paid', async ({ context }) => {
  const { networks, shop } = await visitShop(context, waiting);
  const popup = await openPopup(shop);
  await expect(popup.getByRole('button', { name: 'Back to shop.example' })).toBeVisible();

  await networks.announce({ ...waiting, ...SEEN, sequence: 2 });
  await expect(popup.getByRole('button', { name: 'Back to shop.example' })).toBeVisible();
  const closed = popup.waitForEvent('close');
  await networks.announce({ ...waiting, ...PAID });
  await closed;

  await expect.poll(() => heardAt(shop)).toEqual([
    'ready undefined',
    'status waiting',
    'status seen',
    'seen seen',
    'status paid',
    'paid paid',
    'done paid',
  ]);
  expect(shop.url()).toBe(`${SHOP}/cart`);
});

test('a popup closes as cancelled while nothing has arrived', async ({ context }) => {
  const { shop } = await visitShop(context, waiting);

  const popup = await openPopup(shop);
  await leaveBy(popup, 'Back to shop.example');
  await expect.poll(() => heardAt(shop)).toEqual(['ready undefined', 'status waiting', 'cancelled waiting']);
});

test('a popup of a channel closes as done once money has arrived, also after a jump to the payments', async ({ context }) => {
  const { networks, shop } = await visitShop(context, waitingChannel);
  const popup = await openPopup(shop);
  await expect(popup.getByRole('button', { name: 'Back to shop.example' })).toBeVisible();
  await networks.announce({
    ...waitingChannel,
    status: 'arrivals',
    received: { confirmed: '3000000', pending: '0' },
    transfers: [transferAnswer('3000000')],
    sequence: 2,
  });

  await popup.setViewportSize({ width: 480, height: 760 });
  await popup.getByRole('link', { name: /^Latest: 3\.00 USDC/ }).click();
  await leaveBy(popup, 'Return to shop.example');

  await expect.poll(async () => (await heardAt(shop)).at(-1)).toBe('done arrivals');
});

test('a popup that waits for its payment tells the shop that it is there', async ({ context }) => {
  const { shop } = await visitShop(context, waiting);
  const [popup] = await Promise.all([
    shop.waitForEvent('popup'),
    shop.getByRole('button', { name: 'Order first' }).click(),
  ]);

  await expect(popup.getByRole('heading', { name: 'Opening the checkout' })).toBeVisible();
  await expect.poll(() => heardAt(shop)).toEqual(['opening undefined']);
});

test('a popup that the browser cut off from the shop closes itself', async ({ context }) => {
  await mockNetworks(context);
  // Browsers ignore this header on the answers that a test makes up.
  const server = createServer((_, response) => {
    response.writeHead(200, { 'content-type': 'text/html', 'cross-origin-opener-policy': 'same-origin' });
    response.end(shopPage(''));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const shop = await context.newPage();
  await shop.goto(`http://127.0.0.1:${String((server.address() as AddressInfo).port)}/`);

  const opened = context.waitForEvent('page');
  await shop.getByRole('button', { name: 'Order first' }).click();
  const popup = await opened;

  await expect.poll(() => popup.isClosed()).toBe(true);
  expect(await heardAt(shop)).toEqual([]);
  server.close();
});
