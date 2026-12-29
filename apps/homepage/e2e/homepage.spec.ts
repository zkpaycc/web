import { expect, type Page } from '@playwright/test';
import { testSite } from '@zkpay/site/browser-tests';
import { doubleLetters, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { CHECKOUT_URL } from '../src/example-payment.ts';
import { site } from '../src/pages.tsx';

/** Without a click, because the keyboard test starts at the element that was clicked last. */
async function openDetails(page: Page, title: string): Promise<void> {
  await page
    .locator('details', { has: page.getByText(title, { exact: true }) })
    .evaluate((details: HTMLDetailsElement) => {
      details.open = true;
    });
}

testSite(
  site.pages.map(({ path }) => path),
  [
    {
      name: 'an open question',
      show: async (page) => {
        await page.goto('/');
        await openDetails(page, 'What does it cost?');
      },
    },
    {
      name: 'the demo shop with its options',
      show: async (page) => {
        await page.goto('/demo');
        await openDetails(page, 'Options');
      },
    },
    {
      name: 'the demo payment channel',
      show: async (page) => {
        await page.goto('/demo#channel');
        await expect(page.getByRole('button', { name: 'Create the address' })).toBeVisible();
      },
    },
  ],
);

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('a question opens its answer', async ({ page }) => {
    await page.goto('/');
    const answer = page.getByText('0.5% of each payment, and nothing else.');
    await expect(answer).toBeHidden();

    await page.getByText('What does it cost?').click();

    await expect(answer).toBeVisible();
  });
});

test('the example checkout is a link to the real one', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('link', { name: /^Open the checkout of an example payment/ })).toHaveAttribute('href', CHECKOUT_URL);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a phone reads the link from the QR code in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');

    const scanned = await scanQrCode(page.locator('[data-slot="qr-image"]'));

    expect(scanned).toBe(CHECKOUT_URL.toUpperCase());
  });
}

test('a laptop with letters twice as large gets the menu button, not a squeezed row of links', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Only in Chromium the breakpoints follow the size of the letters');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Menu' });
  await expect(menuButton).toBeHidden();

  await doubleLetters(page);

  await expect(menuButton).toBeVisible();
});

test('the front page has no walls of code and /demo makes zero external requests on load', async ({ page }) => {
  const external: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname !== '127.0.0.1' && url.hostname !== 'localhost') {
      external.push(request.url());
    }
  });

  await page.goto('/');
  await expect(page.getByRole('main').locator('pre')).toHaveCount(0);
  expect(external).toEqual([]);

  await page.goto('/demo');
  await expect(page.getByRole('button', { name: 'Pay with zkpay' })).toBeVisible();
  await page.getByRole('radio', { name: 'Payment channel' }).click();
  await expect(page.getByRole('button', { name: 'Create the address' })).toBeVisible();
  expect(external).toEqual([]);
});

test.describe('buying in the demo shop', () => {
  interface Registered {
    readonly id: string;
    readonly redirect_url: string;
    readonly cancel_url: string;
  }
  const registered: Registered[] = [];

  test.beforeEach(async ({ page }) => {
    registered.length = 0;
    await page.routeWebSocket('wss://rt.zkpay.cc/**', () => undefined);
    await page.route('https://pay.zkpay.cc/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>The checkout</h1>' }),
    );
    await page.route('https://api.zkpay.cc/v2/payments**', async (route) => {
      if (route.request().method() === 'POST') {
        registered.push(route.request().postDataJSON() as Registered);
        await route.fulfill({ status: 201, json: {} });
        return;
      }
      await route.fulfill({ status: 404, json: {} });
    });
    await page.goto('/demo');
  });

  async function buyBeans(page: Page) {
    await page.getByRole('radio', { name: /Espresso beans/ }).click();
    await page.getByRole('button', { name: 'Pay with zkpay' }).click();
    await expect(page.getByRole('heading', { name: 'The checkout' })).toBeVisible();
    const [payment] = registered;
    if (payment === undefined) throw new Error('The demo registered no payment');
    return payment;
  }

  test('opens the checkout and shows the order after it', async ({ page }) => {
    const payment = await buyBeans(page);
    expect(page.url()).toBe(`https://pay.zkpay.cc/p/${payment.id}`);

    await page.goto(payment.redirect_url);

    await expect(page.getByRole('heading', { name: 'Thank you for your order' })).toBeVisible();
    await expect(page.getByText('5.00 USDC on Base Sepolia')).toBeVisible();
    await expect(page.getByText(payment.id)).toBeVisible();
  });

  test('keeps the checkout open for somebody who cancelled', async ({ page }) => {
    const payment = await buyBeans(page);

    await page.goto(payment.cancel_url);

    await expect(page.getByRole('link', { name: 'Open the checkout' })).toHaveAttribute(
      'href',
      `https://pay.zkpay.cc/p/${payment.id}`,
    );
    await page.getByRole('button', { name: 'Buy something else' }).click();
    await expect(page.getByRole('button', { name: 'Pay with zkpay' })).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
  });

  test('says what is wrong with the wallet address', async ({ page }) => {
    await page.getByText('Options', { exact: true }).click();
    await page.getByLabel('Wallet of the shop').fill('0x123');

    await page.getByRole('button', { name: 'Pay with zkpay' }).click();

    await expect(page.getByRole('alert')).toContainText('0x123');
    expect(registered).toEqual([]);
  });
});

test('a short page still ends with the footer at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/404');

  const footer = await page.getByRole('contentinfo').boundingBox();

  expect(footer).not.toBeNull();
  expect(Math.round((footer?.y ?? 0) + (footer?.height ?? 0))).toBe(1400);
});
