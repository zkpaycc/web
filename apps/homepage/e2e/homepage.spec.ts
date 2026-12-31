import { expect, type Page } from '@playwright/test';
import type { Payment } from '@zkpay/sdk';
import { testSite } from '@zkpay/site/browser-tests';
import { doubleLetters, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { CHECKOUT_URL } from '../src/example-payment.ts';
import { site } from '../src/pages.tsx';
import { paymentAnswer, transferAnswer, type NewPaymentBody } from '../test/demo-api.ts';

/** Without a click, because the keyboard test starts at the element that was clicked last. */
async function openDetails(page: Page, title: string): Promise<void> {
  await page
    .locator('details', { has: page.getByText(title, { exact: true }) })
    .evaluate((details: HTMLDetailsElement) => {
      details.open = true;
    });
}

const KINDS = [
  { tab: 'One-time payment', text: 'Quick return to your shop' },
  { tab: 'Payment channel', text: 'Example channel' },
];

async function chooseKind(page: Page, tab: string): Promise<void> {
  await page.goto('/');
  await page.getByRole('radio', { name: tab }).check();
}

testSite(
  site.pages.map(({ path }) => path),
  [
    { name: 'the front page with a payment channel', show: (page) => chooseKind(page, 'Payment channel') },
    {
      name: 'the front page with an answer',
      show: async (page) => {
        await page.goto('/');
        await openDetails(page, 'Do I need an account?');
      },
    },
    {
      name: 'the answers, all of them open',
      show: async (page) => {
        await page.goto('/faq');
        for (const question of await page.locator('main summary').all()) await question.click();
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
        await page.goto('/demo');
        await page.getByRole('radio', { name: 'Payment channel' }).check();
        await expect(page.getByRole('button', { name: 'Show the address' })).toBeVisible();
      },
    },
  ],
);

function testShowcase(): void {
  for (const { tab, text } of KINDS) {
    test(`the picture of the checkout shows "${tab}", and only that`, async ({ page }) => {
      await chooseKind(page, tab);
      const checkout = page.getByRole('region', { name: 'The checkout' });

      await expect(checkout.getByText(text)).toBeVisible();
      for (const other of KINDS.filter((kind) => kind.tab !== tab)) {
        await expect(checkout.getByText(other.text)).toBeHidden();
      }
    });
  }
}

function testAmounts(): void {
  test('the front page works out what is left of the chosen amount', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('995.00 USDC', { exact: true })).toBeVisible();

    await page.getByRole('radio', { name: '10,000', exact: true }).check();

    await expect(page.getByText('9,950.00 USDC', { exact: true })).toBeVisible();
    await expect(page.getByText('995.00 USDC', { exact: true })).toBeHidden();
  });
}

function testAnswers(): void {
  test('a question on the front page opens its answer', async ({ page }) => {
    await page.goto('/');
    const answer = page.getByText('No. A wallet address is enough');
    await expect(answer).toBeHidden();

    await page.getByRole('heading', { name: 'Do I need an account?' }).click();

    await expect(answer).toBeVisible();
  });
}

testShowcase();
testAmounts();
testAnswers();

test.describe('on a phone without JavaScript', () => {
  test.use({ viewport: { width: 360, height: 740 }, javaScriptEnabled: false });
  testShowcase();
  testAmounts();
  testAnswers();
});

test('a link to a question opens its answer, also on the same page', async ({ page }) => {
  await page.goto('/faq#do-i-need-an-account');
  await expect(page.getByText('No. A wallet address is enough')).toBeVisible();
  const other = page.getByText('0.5% of each payment, and nothing else.');
  await expect(other).toBeHidden();

  await page.goto('/faq#what-does-it-cost');

  await expect(other).toBeVisible();
  await expect(page.getByRole('heading', { name: 'What does it cost?' })).toBeInViewport();
});

test('the example checkout is a link to the real one', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('link', { name: 'Open the example checkout' })).toHaveAttribute('href', CHECKOUT_URL);
});

for (const viewport of [{ width: 360, height: 740 }, { width: 1280, height: 800 }]) {
  test(`the link to a payment channel opens it below the header in a window of ${String(viewport.width)} pixels`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.getByText('Payment channel', { exact: true }).first().click();
    await page.getByRole('link', { name: 'Try a payment channel' }).click();

    const choice = page.getByRole('radio', { name: 'Payment channel' });
    await expect(choice).toBeChecked();
    const headerHeight = (await page.getByRole('banner').boundingBox())?.height ?? Number.NaN;
    const top = (await choice.boundingBox())?.y;
    expect(top).toBeGreaterThan(headerHeight);
    expect(top).toBeLessThan(headerHeight + 100);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a phone reads the link from the QR code in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');

    const scanned = await scanQrCode(page.getByRole('img', { name: 'QR code that opens the example checkout' }));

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

test('switching the demo to a payment channel loads nothing from elsewhere', async ({ page, baseURL }) => {
  await page.goto('/demo');
  const elsewhere: string[] = [];
  page.on('request', (request) => {
    if (!request.url().startsWith(`${baseURL ?? ''}/`)) elsewhere.push(request.url());
  });

  await page.getByRole('radio', { name: 'Payment channel' }).click();

  await expect(page.getByRole('button', { name: 'Show the address' })).toBeVisible();
  expect(elsewhere).toEqual([]);
});

test.describe('buying in the demo shop', () => {
  const registered: NewPaymentBody[] = [];
  let changes: Partial<Payment>;

  test.beforeEach(async ({ page }) => {
    registered.length = 0;
    changes = {};
    await page.routeWebSocket('wss://rt.zkpay.cc/**', () => undefined);
    await page.context().route('https://pay.zkpay.cc/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>The checkout</h1>' }),
    );
    await page.route('https://api.zkpay.cc/v2/payments**', async (route) => {
      if (route.request().method() === 'POST') registered.push(route.request().postDataJSON() as NewPaymentBody);
      const latest = registered.at(-1);
      await route.fulfill(latest === undefined ? { status: 404, json: {} } : { json: paymentAnswer(latest, changes) });
    });
    await page.goto('/demo');
  });

  const seen: Partial<Payment> = {
    status: 'seen',
    received: { confirmed: '0', pending: '12000000' },
    transfers: [transferAnswer('12000000', 'detected')],
  };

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

    changes = seen;
    await page.goto(payment.redirect_url ?? '');

    await expect(page.getByRole('heading', { name: 'Thank you for your order' })).toBeVisible();
    await expect(page.getByText('12.00 USDC on Base Sepolia')).toBeVisible();
    await expect(page.getByText(payment.id)).toBeVisible();
  });

  test('shows the shop how the payment moves along, without a live connection', async ({ page }) => {
    await page.routeWebSocket('wss://rt.zkpay.cc/**', (socket) => socket.close());
    const payment = await buyBeans(page);
    changes = seen;
    await page.goto(payment.redirect_url ?? '');
    await expect(page.getByText('12.00 USDC seen')).toBeVisible();
    await expect(page.getByText('The shop ships it when the payment is confirmed.')).toBeVisible();

    changes = {
      sequence: 2,
      status: 'paid',
      amount_status: 'paid',
      received: { confirmed: '12000000', pending: '0' },
      transfers: [transferAnswer('12000000', 'confirmed')],
    };

    await expect(page.getByText('12.00 USDC confirmed')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Paid', { exact: true })).toBeVisible();
    await expect(page.getByText('The payment is confirmed, so the shop can ship it.')).toBeVisible();
  });

  test('gives a customer the same address again, in the theme of the page', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.getByRole('button', { name: 'Switch between light and dark' }).click();
    await page.getByRole('radio', { name: 'Payment channel' }).click();
    await page.getByRole('button', { name: 'Show the address' }).click();
    const channel = page.locator('zkpay-channel');
    await expect(channel).toHaveAttribute('theme', 'dark');
    await expect(channel.getByText('0x', { exact: false }).first()).toBeVisible();

    await page.getByRole('button', { name: 'Choose another customer' }).click();
    await page.getByRole('button', { name: 'Show the address' }).click();

    await expect(channel).toHaveAttribute('payment-id', registered[0]?.id ?? '');
    expect(registered).toHaveLength(1);
  });

  test('keeps the checkout open for somebody who cancelled', async ({ page }) => {
    const payment = await buyBeans(page);

    await page.goto(payment.cancel_url ?? '');

    await expect(page.getByRole('link', { name: 'Open the checkout' })).toHaveAttribute(
      'href',
      `https://pay.zkpay.cc/p/${payment.id}`,
    );
    await page.getByRole('button', { name: 'Buy something else' }).click();
    await expect(page.getByRole('button', { name: 'Pay with zkpay' })).toBeVisible();
    expect(new URL(page.url()).search).toBe('');
  });

  async function buyInPopup(page: Page) {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.getByText('Options', { exact: true }).click();
    await page.getByRole('radio', { name: 'In a popup' }).click();
    const opened = page.waitForEvent('popup');
    await page.getByRole('button', { name: 'Pay with zkpay' }).click();
    const popup = await opened;
    await expect(popup.getByRole('heading', { name: 'The checkout' })).toBeVisible();
    await expect(page.getByText('The checkout is open', { exact: true })).toBeVisible();
    return popup;
  }

  test('does not thank a customer who closes the popup without paying', async ({ page }) => {
    const popup = await buyInPopup(page);

    await popup.close();

    await expect(page.getByText('You left the checkout', { exact: true })).toBeVisible();
    await expect(page.getByText('Thank you for your order')).toHaveCount(0);
  });

  test('thanks the customer as soon as the popup has seen the money', async ({ page }) => {
    const popup = await buyInPopup(page);

    await popup.evaluate(() => {
      const paymentId = window.location.pathname.split('/').pop();
      (window.opener as Window).postMessage({ type: 'zkpay:checkout:seen', paymentId }, '*');
    });
    await expect(page.getByText('Thank you for your order', { exact: true })).toBeVisible();
    await popup.close();

    await expect(page.getByText('Thank you for your order', { exact: true })).toBeVisible();
  });

  test('keeps the order while the customer looks at the payment channel', async ({ page }) => {
    const popup = await buyInPopup(page);
    await popup.close();

    await page.getByRole('radio', { name: 'Payment channel' }).click();
    await expect(page.getByRole('button', { name: 'Show the address' })).toBeVisible();
    await expect(page.getByText('You left the checkout', { exact: true })).toBeHidden();
    await page.getByRole('radio', { name: 'One-time payment' }).click();

    await expect(page.getByText('You left the checkout', { exact: true })).toBeVisible();
  });

  test('says what is wrong with the wallet address', async ({ page }) => {
    await page.getByText('Options', { exact: true }).click();
    await page.getByRole('textbox', { name: 'Wallet of the shop' }).fill('0x123');

    await page.getByRole('button', { name: 'Pay with zkpay' }).click();

    await expect(page.getByRole('alert')).toContainText('0x123');
    expect(registered).toEqual([]);
  });
});

test('the theme that a reader chose is there before the next page is drawn', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Switch between light and dark' }).click();
  await page.goto('/fees', { waitUntil: 'commit' });
  await page.waitForFunction(() => performance.getEntriesByType('paint').length > 0);

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a short page still ends with the footer at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/404');

  const footer = await page.getByRole('contentinfo').boundingBox();

  expect(footer).not.toBeNull();
  expect(Math.round((footer?.y ?? 0) + (footer?.height ?? 0))).toBe(1400);
});
