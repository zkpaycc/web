import { expect, test, type Page } from '@playwright/test';
import { NEWEST_CONFIRMED_BLOCK, installLocalFirstNetwork } from './fixtures.ts';

const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;

async function inspect(page: Page, text: string): Promise<void> {
  await page.goto('/x');
  await page.getByRole('textbox', { name: /^Payment id/ }).fill(text);
  await page.getByRole('button', { name: 'Inspect' }).click();
}

test.describe('a transaction hash in the explorer, which also has the shape of a Sui address', () => {
  for (const [headline, block] of [
    ['Confirmed on Base', NEWEST_CONFIRMED_BLOCK],
    ['Pending on Base', NEWEST_CONFIRMED_BLOCK + 1],
  ] as const) {
    test(`shows "${headline}" for block ${String(block)}`, async ({ page }) => {
      const network = await installLocalFirstNetwork(page, {
        txMock: { [HASH_OR_SUI_ADDRESS]: { networkHostIncludes: 'mainnet.base', kind: 'wrong_address', block } },
      });

      await inspect(page, HASH_OR_SUI_ADDRESS);

      await expect(page.getByTestId('tx-lookup-result')).toContainText(headline);
      await expect(page).toHaveURL(/\/x$/);
      network.assertZeroZkpayRequests();
    });
  }

  test('opens as an address when no network knows such a transaction', async ({ page }) => {
    await installLocalFirstNetwork(page);

    await inspect(page, HASH_OR_SUI_ADDRESS);

    await expect(page).toHaveURL(new RegExp(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}$`));
  });

  test('leaves the choice to the reader when no network answers', async ({ page }) => {
    await installLocalFirstNetwork(page, { mode: 'all-down' });

    await inspect(page, HASH_OR_SUI_ADDRESS);
    await expect(page.getByTestId('tx-lookup-result')).toContainText("Can't reach network RPCs right now");
    await page.getByRole('link', { name: 'Open it as an address' }).click();

    await expect(page).toHaveURL(new RegExp(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}$`));
  });
});
