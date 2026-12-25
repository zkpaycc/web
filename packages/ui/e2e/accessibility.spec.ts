import { expect, type Page } from '@playwright/test';
import { expectAccessible, findMisfits, findSmallTargets, test } from './checks.ts';

const THEMES = [
  { name: 'light', colorScheme: 'light', contrast: 'no-preference' },
  { name: 'dark', colorScheme: 'dark', contrast: 'no-preference' },
  { name: 'light with more contrast', colorScheme: 'light', contrast: 'more' },
  { name: 'dark with more contrast', colorScheme: 'dark', contrast: 'more' },
] as const;

const OVERLAYS = ['Open the dialog', 'Open the confirm dialog', 'Menu', 'Display settings'];

async function speakArabic(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radio', { name: 'العربية' }).click();
  await page.keyboard.press('Escape');
}

for (const { name, colorScheme, contrast } of THEMES) {
  test.describe(`in ${name}`, () => {
    test.use({ colorScheme, contrast });

    for (const width of [320, 1280]) {
      test(`every component is accessible at ${String(width)}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto('/');

        await expectAccessible(page);
      });
    }

    for (const opener of OVERLAYS) {
      test(`what "${opener}" shows is accessible`, async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: opener, exact: true }).click();
        await page.waitForTimeout(300);

        await expectAccessible(page);
      });
    }
  });
}

test('a finger can hit every control on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/');

  expect(await findSmallTargets(page)).toEqual([]);
});

for (const language of ['English', 'Arabic']) {
  test(`${language} fits a narrow phone with letters twice as large`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/');
    if (language === 'Arabic') await speakArabic(page);
    await page.locator('html').evaluate((html) => {
      html.style.fontSize = '200%';
    });

    expect(await findMisfits(page)).toEqual([]);
  });
}

test('an address takes the place of its placeholder without moving what follows', async ({ page }) => {
  await page.goto('/');
  const heightOf = async (slot: string): Promise<number | undefined> =>
    (await page.locator(`[data-slot="${slot}"]`).first().boundingBox())?.height;

  for (const width of [320, 360, 390, 414, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await heightOf('address-placeholder'), `at ${String(width)}px`).toBe(await heightOf('address-block'));
  }
});

test('the marked group and the QR code survive a forced colour scheme', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can pretend to be in a forced colour scheme');
  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  await page.goto('/');

  const markedGroup = page.locator('[data-marked]').first();
  const sides = ['border-inline-start-width', 'border-inline-end-width', 'border-bottom-width'];
  for (const side of sides) await expect(markedGroup).not.toHaveCSS(side, '0px');
  const qr = page.locator('[data-slot="qr-image"]');
  await expect(qr.locator('rect')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await expect(qr.locator('path')).toHaveCSS('fill', 'rgb(9, 13, 22)');
});

test('an address and an id that are selected by hand come out in one piece', async ({ page }) => {
  await page.goto('/');
  await page.locator('[data-slot="id-text"]').getByRole('button', { name: 'Show all' }).click();
  const selectText = (selector: string): Promise<string> =>
    page.locator(selector).first().evaluate((element) => {
      const selection = getSelection();
      selection?.selectAllChildren(element);
      return selection?.toString() ?? '';
    });

  expect(await selectText('[data-slot="address-groups"]')).toBe('0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24');
  expect((await selectText('[data-slot="address-block"]')).trim()).toMatch(/\n0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24\n/);
  expect(await selectText('[data-slot="id-text"] [data-slot="copy-value"]')).toMatch(/^zkpay1\w+$/);
});
