import { expect, type Locator } from '@playwright/test';
import { SUPPORTED_LOCALES, englishMessages } from '@zkpay/i18n';
import { findMisfits, measureLayoutShift, test } from '@zkpay/ui/browser-checks';
import { paymentAnswer } from '../test/payment-answer.ts';
import { mockNetworks } from './network.ts';
import { PAYMENTS, SCREENS, WITH_ZKPAY } from './screens.ts';

const { usdc } = PAYMENTS;
/** Phones, the first width of each layout, and a large monitor. */
const WIDTHS = [320, 375, 430, 640, 768, 1024, 1280, 1920];
/** Its status comes first and pushes the pay card down, which nobody can know before zkpay has answered. */
const OPENS_WITH_NEWS = 'a payment that is partly paid';

for (const { name, show } of SCREENS) {
  test(`everything fits in windows of every width: ${name}`, async ({ page }) => {
    await show(page, englishMessages);

    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 });
      expect(await findMisfits(page), `${String(width)}px`).toEqual([]);
    }
  });
}

test.describe('no more than one button stands out', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'It is the same in every engine');

  for (const { name, show } of SCREENS) {
    test(`on this screen: ${name}`, async ({ page }) => {
      await show(page, englishMessages);

      const dialog = page.getByRole('dialog');
      const layer = (await dialog.count()) > 0 ? dialog : page.getByRole('main');
      const mainButtons = await layer.locator('.bg-primary:is(button, a):visible').allTextContents();

      expect(mainButtons.length, mainButtons.join(', ')).toBeLessThanOrEqual(1);
    });
  }
});

test.describe('while a screen loads, what is there already stays in its place', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'Only Chromium measures it');

  for (const { name, show } of SCREENS.filter(({ name, isFirstView }) => isFirstView && name !== OPENS_WITH_NEWS)) {
    for (const { device, ...viewport } of [
      { device: 'a phone', width: 375, height: 740 },
      { device: 'a desktop', width: 1280, height: 900 },
    ]) {
      test(`${name}, on ${device}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        const readShift = await measureLayoutShift(page);

        await show(page, englishMessages);

        const { score, moved } = await readShift();
        expect(score, moved.join('\n')).toBeLessThan(0.05);
      });
    }
  }
});

for (const locale of SUPPORTED_LOCALES) {
  test.describe(`for a reader in "${locale}"`, () => {
    test.use({ locale, viewport: { width: 320, height: 740 } });

    test('the header is one line on the narrowest phone', async ({ page }) => {
      await page.goto('/x');
      const settings = page.getByRole('banner').getByRole('button');
      await expect(settings).toBeVisible();

      const logo = page.getByRole('banner').getByRole('link').first();
      const middleOf = async (element: Locator): Promise<number> => {
        const { y = 0, height = 0 } = (await element.boundingBox()) ?? {};
        return y + height / 2;
      };

      expect(await middleOf(settings)).toBeCloseTo(await middleOf(logo), 0);
    });
  });
}

test('the footer of a short page is at the bottom of the window', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 1200 });
  await page.goto('/o');

  const { y = 0, height = 0 } = (await page.getByRole('contentinfo').boundingBox()) ?? {};

  expect(y + height).toBeCloseTo(1200, 0);
});

test('a heading breaks between words, not between an amount and its coin', async ({ page }) => {
  const received = { confirmed: '20000000', pending: '0' };
  await mockNetworks(page, { registered: paymentAnswer(usdc, { status: 'partial', received }) });
  await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
  const heading = page.getByRole('heading', { name: 'Received 20.00 USDC of 25.00 USDC' });
  await expect(heading).toBeVisible();

  for (const width of [320, 360, 375, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 800 });

    const linesOfAmounts = await heading.locator('bdi').evaluateAll((amounts) =>
      amounts.map((amount) => {
        const range = document.createRange();
        range.selectNodeContents(amount);
        return range.getClientRects().length;
      }),
    );

    expect(linesOfAmounts, `${String(width)}px`).toEqual([1, 1]);
  }
});
