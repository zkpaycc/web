import { markedGroup } from '@zkpay/core';
import { expect, type Page } from '@playwright/test';
import { findMisfits, test } from '@zkpay/ui/browser-checks';
import { mockNetworks } from './network.ts';
import { PAYMENTS, shownAddress } from './screens.ts';

const { usdc } = PAYMENTS;
const { address } = usdc.deposit;
const { groups, index: markedIndex } = markedGroup(address);
const MARKED_GROUP = groups[markedIndex] ?? '';

const copyButton = (page: Page) => page.getByRole('button', { name: 'Copy Base address' });

/** Only Chromium lets a test read the clipboard, so this pastes it into a field instead. */
async function readClipboard(page: Page): Promise<string> {
  const field = page.locator('#clipboard');
  await page.evaluate(() => {
    document.body.append(Object.assign(document.createElement('textarea'), { id: 'clipboard' }));
  });
  await field.press('ControlOrMeta+V');
  await expect(field).not.toHaveValue('');
  return field.inputValue();
}

async function refuseToCopy(page: Page): Promise<void> {
  await page.addInitScript(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  });
}

test.beforeEach(async ({ page, context, browserName }) => {
  // Without a window, Chromium refuses what every real one allows after a click. The others don't know the permission.
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-write']);
  await mockNetworks(page);
});

test('one click on the payment address selects all of it, and it is copied in one piece', async ({ page }) => {
  await page.goto(`/p/${usdc.id}`);

  await shownAddress(page).click();
  await page.keyboard.press('ControlOrMeta+C');

  expect(await readClipboard(page)).toBe(address);
});

test('one click on a command selects all of it, and it is copied on one line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(`/x/${usdc.id}#area=forward`);
  const command = page.getByRole('code');
  await expect(command).toContainText('--key');

  await command.click();
  await page.keyboard.press('ControlOrMeta+C');

  expect(await readClipboard(page)).toBe(await command.textContent());
});

test('the button copies the payment address and announces the marked group', async ({ page }) => {
  await page.goto(`/p/${usdc.id}`);

  await copyButton(page).click();
  await expect(page.getByRole('button', { name: 'Copied' })).toBeVisible();
  const liveRegion = page.locator('[data-slot="live-region"]');
  await expect(liveRegion).toContainText(MARKED_GROUP);
  await expect(liveRegion).toContainText(`check that ${MARKED_GROUP} appears in the middle of the address.`);

  expect(await readClipboard(page)).toBe(address);
});

test.describe('in Arabic', () => {
  test.use({ locale: 'ar' });

  test('copying the payment address announces the marked group in Arabic', async ({ page }) => {
    await page.goto(`/p/${usdc.id}`);

    await page.getByRole('button', { name: 'نسخ عنوان Base' }).click();
    const liveRegion = page.locator('[data-slot="live-region"]');
    await expect(liveRegion).toContainText(MARKED_GROUP);
    await expect(liveRegion).toContainText(`تحقق من ظهور ${MARKED_GROUP} في منتصف العنوان.`);
  });
});

test('a click on a link or on a choice selects nothing', async ({ page }) => {
  await page.goto(`/p/${usdc.id}`);
  await page.getByRole('button', { name: 'Payment details' }).click();

  await page.getByRole('link', { name: 'Read-only record' }).click({ modifiers: ['ControlOrMeta'] });

  expect(await page.evaluate(() => getSelection()?.toString())).toBe('');
});

test.describe('when the browser refuses to copy', () => {
  test.beforeEach(({ page }) => refuseToCopy(page));

  test('the page selects the address, and the payer copies it with the keyboard', async ({ page }) => {
    await page.goto(`/p/${usdc.id}`);

    await copyButton(page).click();
    await expect(page.getByRole('textbox', { name: 'Copy Base address' })).toBeFocused();
    await page.keyboard.press('ControlOrMeta+C');

    expect(await readClipboard(page)).toBe(address);
  });

  test('a long text stays inside the screen of a phone', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(`/x/${usdc.id}`);

    await page.getByRole('button', { name: 'Copy summary' }).click();
    await expect(page.getByRole('textbox', { name: 'Copy summary' })).toBeFocused();

    expect(await findMisfits(page)).toEqual([]);
  });
});
