import { expect, test, type Page } from '@playwright/test';
import { assertAccessible, getE2eGoldenIds, installLocalFirstNetwork } from './fixtures.ts';

function readClipboard(page: Page): Promise<string> {
  return page.evaluate(() => navigator.clipboard.readText());
}

function refuseToCopy(page: Page): Promise<void> {
  return page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('Denied', 'NotAllowedError'));
  });
}

test.describe('copying', () => {
  let address: string;
  let id: string;

  test.beforeEach(async ({ page, context }) => {
    const { evmBaseUsdc } = await getE2eGoldenIds();
    id = evmBaseUsdc.id;
    address = evmBaseUsdc.deposit.address;
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await installLocalFirstNetwork(page, { evmDepositAddress: address });
  });

  test.describe('the payment address', () => {
    test.beforeEach(async ({ page }) => {
      await page.goto(`/p/${id}`);
      await page.evaluate(() => navigator.clipboard.writeText('an older address'));
    });

    test('gives the whole address in one piece to a payer who selects it by hand', async ({ page }) => {
      await page.locator('.zk-address__groups').evaluate((groups) => getSelection()?.selectAllChildren(groups));
      await page.keyboard.press('ControlOrMeta+C');

      expect(await readClipboard(page)).toBe(address);
    });

    test('selects the address for the payer when the browser refuses to copy', async ({ page }) => {
      await refuseToCopy(page);
      await page.getByRole('button', { name: 'Copy Base address' }).first().click();
      await expect(page.getByRole('textbox', { name: 'Copy Base address' })).toBeFocused();
      await assertAccessible(page, 'copy refused');
      await page.keyboard.press('ControlOrMeta+C');

      expect(await readClipboard(page)).toBe(address);
    });
  });

  test.describe('on a phone', () => {
    test.use({ viewport: { width: 360, height: 740 } });

    test('keeps the page as wide as the screen when the browser refuses to copy a long text', async ({ page }) => {
      await page.goto(`/x/${id}`);
      await refuseToCopy(page);
      await page.getByRole('button', { name: 'Copy structured summary' }).click();
      await expect(page.getByRole('textbox', { name: 'Copy structured summary' })).toBeFocused();

      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
      ).toBe(0);
    });
  });
});
