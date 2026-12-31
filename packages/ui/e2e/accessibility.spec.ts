import { expect, type Locator, type Page } from '@playwright/test';
import { doubleLetters, expectAccessibleInEveryTheme, findMisfits, findSmallTargets, test } from './checks.ts';

const OVERLAYS = ['Open the dialog', 'Open the confirm dialog', 'Menu', 'Display settings'];

async function speakArabic(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Display settings' }).click();
  await page.getByRole('radio', { name: 'العربية' }).click();
  await page.keyboard.press('Escape');
}

test('every component passes accessibility, touch targets, sizing, selection and zoom checks', async ({
  page,
}) => {
  await page.goto('/');

  await test.step('accessible in every theme', () => expectAccessibleInEveryTheme(page));

  await test.step('touch targets on a phone', async () => {
    await page.setViewportSize({ width: 360, height: 740 });
    expect(await findSmallTargets(page)).toEqual([]);
  });

  await test.step('address placeholder height matches loaded address', async () => {
    const heightOf = async (slot: string): Promise<number | undefined> =>
      (await page.locator(`[data-slot="${slot}"]`).first().boundingBox())?.height;

    for (const width of [320, 360, 390, 414, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await heightOf('address-placeholder'), `at ${String(width)}px`).toBe(await heightOf('address-block'));
    }
  });

  await test.step('hand-selected address and id come out in one piece', async () => {
    await page.locator('[data-slot="id-text"]').getByRole('button', { name: 'Show all' }).click();
    const selectText = (selector: string): Promise<string> =>
      page.locator(selector).first().evaluate((element) => {
        const selection = getSelection();
        selection?.selectAllChildren(element);
        return selection?.toString() ?? '';
      });

    expect(await selectText('[data-slot="address-groups"]')).toBe('0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24');
    expect((await selectText('[data-slot="address-block"]')).trim()).toMatch(
      /\n0x9F3a6c1e5B7D2048aAc41b2E6f0D9b83C75e1A24\n/,
    );
    expect(await selectText('[data-slot="id-text"] [data-slot="copy-value"]')).toMatch(/^zkpay1\w+$/);
  });

  await test.step('fits a narrow phone with letters twice as large in English and Arabic', async () => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto('/');
    await doubleLetters(page);
    expect(await findMisfits(page), 'English').toEqual([]);

    await speakArabic(page);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('body')).toHaveCSS('font-size', '32px');
    expect(await findMisfits(page), 'Arabic').toEqual([]);
  });
});

test('every overlay is accessible in every theme', async ({ page }) => {
  await page.goto('/');

  for (const opener of OVERLAYS) {
    await test.step(opener, async () => {
      await page.getByRole('button', { name: opener, exact: true }).click();
      await expectAccessibleInEveryTheme(page);
      await page.keyboard.press('Escape');
      await expect(page.locator('[role="dialog"], [role="alertdialog"], [role="menu"]')).toHaveCount(0);
    });
  }
});

test('marked group, QR code and chosen options survive a forced colour scheme', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'Only Chromium can pretend to be in a forced colour scheme');
  const groundOf = (part: Locator): Promise<string> => part.evaluate((node) => getComputedStyle(node).backgroundColor);

  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/');
  const button = page.locator('[data-slot="radio-group-item"][data-checked]');
  expect(await groundOf(button.locator('[data-slot="radio-group-indicator"]'))).not.toBe(await groundOf(button));

  await page.getByRole('button', { name: 'Display settings' }).click();
  const chosen = page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'System' });
  await expect(chosen).toBeChecked();
  expect(await groundOf(chosen)).not.toBe(await groundOf(page.locator('body')));
  await expect(chosen, 'the browser puts no plate of its own behind the text').toHaveCSS('forced-color-adjust', 'none');
  await page.keyboard.press('Escape');

  await page.emulateMedia({ forcedColors: 'active', colorScheme: 'dark' });
  const markedGroup = page.locator('[data-marked]').first();
  const sides = ['border-inline-start-width', 'border-inline-end-width', 'border-bottom-width'];
  for (const side of sides) await expect(markedGroup).not.toHaveCSS(side, '0px');
  const qr = page.locator('[data-slot="qr-image"]');
  await expect(qr.locator('rect')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await expect(qr.locator('path')).toHaveCSS('fill', 'rgb(9, 13, 22)');
});
