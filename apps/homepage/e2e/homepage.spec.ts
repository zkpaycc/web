import { expect, test } from '@playwright/test';
import { enlargeText, expectAccessible, setBrowserFontSize, testPages } from '@zkpay/site/browser-tests';
import jsQR from 'jsqr';
import { CREATE_COMMAND } from '../src/example-payment.ts';
import { site } from '../src/pages.tsx';

testPages(site.pages.map(({ path }) => path));

const WAYS = [
  { tab: 'By hand', text: 'Enter the address of your own wallet' },
  { tab: 'In code', text: 'curl https://api.zkpay.cc/v2/payments' },
  { tab: 'By an agent', text: 'https://docs.zkpay.cc/llms.txt' },
];

for (const { tab, text } of WAYS) {
  test(`the tab "${tab}" shows its own way to make a payment, and only that one`, async ({ page }) => {
    await page.goto('/');
    const card = page.getByRole('region', { name: 'One payment, three ways to make it' });
    await card.getByRole('radio', { name: tab }).check();

    await expect(card.getByText(text)).toBeVisible();
    for (const other of WAYS.filter((way) => way.tab !== tab)) {
      await expect(card.getByText(other.text)).toBeHidden();
    }
    await expect(card.getByRole('link', { name: 'Open this payment' })).toBeVisible();
    await expectAccessible(page);
  });
}

test.describe('on a phone without JavaScript', () => {
  test.use({ viewport: { width: 360, height: 740 }, javaScriptEnabled: false });

  test('the tabs still work', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('radio', { name: 'In code' }).check();

    await expect(page.getByText('curl https://api.zkpay.cc/v2/payments')).toBeVisible();
    await expect(page.getByText('Enter the address of your own wallet')).toBeHidden();
  });
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`a phone reads the link from the QR code in the ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('/');
    const photo = await page.getByRole('img', { name: 'QR code that opens this payment' }).screenshot();
    const { pixels, width, height } = await page.evaluate(async (png) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const { width, height } = image;
      const context = new OffscreenCanvas(width, height).getContext('2d');
      context?.drawImage(image, 0, 0);
      return { pixels: [...(context?.getImageData(0, 0, width, height).data ?? [])], width, height };
    }, photo.toString('base64'));
    const link = await page.getByRole('link', { name: 'Open this payment' }).getAttribute('href');

    expect(jsQR(new Uint8ClampedArray(pixels), width, height)?.data).toBe(link?.toUpperCase());
  });
}

for (const fontSize of ['100%', '200%']) {
  test(`the QR code leaves the amount readable on a phone with letters at ${fontSize}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    await enlargeText(page, fontSize);
    const card = page.locator('.home-checkout__card');
    const [qr, terms] = await card.evaluate(({ children }) =>
      [...children].map((child) => {
        const { width, height, top, right, bottom, left } = child.getBoundingClientRect();
        return { width, height, top, right, bottom, left, cutOff: child.scrollWidth - child.clientWidth };
      }),
    );
    if (qr === undefined || terms === undefined) throw new Error('The card needs a QR code and the terms');

    expect(qr).toMatchObject({ width: 136, height: 136 });
    expect(qr.right <= terms.left || qr.bottom <= terms.top).toBe(true);
    expect(terms.cutOff).toBe(0);
  });
}

test('a laptop with letters twice as large gets the menu button, not a squeezed row of links', async ({
  page,
  browserName,
}) => {
  test.skip(browserName === 'webkit', 'only Chromium lets a test set the font size of the browser');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Menu' });
  await expect(menuButton).toBeHidden();

  await setBrowserFontSize(page, 32);

  await expect(menuButton).toBeVisible();
});

test.describe('in high contrast', () => {
  test.use({ forcedColors: 'active' });
  test.skip(({ browserName }) => browserName === 'webkit', 'Safari has no such mode');

  test('the chosen tab still differs from the others', async ({ page }) => {
    await page.goto('/');
    const outlineOf = (tab: string): Promise<string> =>
      page
        .locator('.home-ways__tabs label', { hasText: tab })
        .evaluate((label) => getComputedStyle(label).outlineStyle);

    expect(await outlineOf('By hand')).toBe('solid');
    expect(await outlineOf('In code')).toBe('none');
  });
});

test('a reader can copy the request that makes a payment', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'only Chromium lets a test read the clipboard');
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/');
  await page.getByRole('radio', { name: 'In code' }).check();
  await page.getByRole('button', { name: 'Copy' }).first().click();

  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(CREATE_COMMAND);
});

test('no line of code on the front page is cut off on a desktop', async ({ page }) => {
  await page.goto('/');
  const cutOff = await page
    .getByRole('main')
    .locator('pre')
    .evaluateAll((blocks) =>
      blocks.filter(({ scrollWidth, clientWidth }) => scrollWidth > clientWidth).map(({ textContent }) => textContent),
    );

  expect(cutOff).toEqual([]);
});

test('a short page still ends with the footer at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto('/404');

  const footer = await page.getByRole('contentinfo').boundingBox();

  expect(footer).not.toBeNull();
  expect(Math.round((footer?.y ?? 0) + (footer?.height ?? 0))).toBe(1400);
});
