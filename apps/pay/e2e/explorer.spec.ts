import { expect, test, type Page } from '@playwright/test';
import { NEWEST_CONFIRMED_BLOCK, installLocalFirstNetwork } from './fixtures.ts';

const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

async function inspect(page: Page, text: string): Promise<void> {
  await page.goto('/x');
  await page.getByRole('textbox', { name: /^Payment id/ }).fill(text);
  await page.getByRole('button', { name: 'Inspect' }).click();
}

test.describe('a text in the explorer that can be a transaction hash or an address', () => {
  for (const [headline, block] of [
    ['Confirmed on Base', NEWEST_CONFIRMED_BLOCK],
    ['Pending on Base', NEWEST_CONFIRMED_BLOCK + 1],
  ] as const) {
    test(`shows "${headline}" for a transaction in block ${String(block)}`, async ({ page }) => {
      const network = await installLocalFirstNetwork(page, {
        txMock: { [HASH_OR_SUI_ADDRESS]: { networkHostIncludes: 'mainnet.base', kind: 'wrong_address', block } },
      });

      await inspect(page, HASH_OR_SUI_ADDRESS);

      await expect(page.getByTestId('tx-lookup-result')).toContainText(headline);
      await expect(page).toHaveURL(/\/x$/);
      network.assertZeroZkpayRequests();
    });
  }

  test('opens the Solana address when no network knows such a transaction', async ({ page }) => {
    await installLocalFirstNetwork(page);

    await inspect(page, DIGEST_OR_SOLANA_ADDRESS);

    await expect(page).toHaveURL(new RegExp(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}$`));
  });

  for (const [headline, mode] of [
    ['Transaction not found', 'healthy'],
    ["Can't reach the networks right now", 'all-down'],
  ] as const) {
    test(`leaves the choice to the reader after "${headline}"`, async ({ page }) => {
      await installLocalFirstNetwork(page, { mode });

      await inspect(page, HASH_OR_SUI_ADDRESS);
      await expect(page.getByTestId('tx-lookup-result')).toContainText(headline);
      await page.getByRole('link', { name: 'Open it as an address' }).click();

      await expect(page).toHaveURL(new RegExp(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}$`));
    });
  }
});
