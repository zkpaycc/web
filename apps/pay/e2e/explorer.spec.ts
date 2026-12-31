import { readFile } from 'node:fs/promises';
import { expect, type Page } from '@playwright/test';
import { scanQrCode, test } from '@zkpay/ui/browser-checks';
import { BASE } from '../test/payments.ts';
import { NEWEST_BLOCK, mockNetworks } from './network.ts';
import { PAYMENTS, button } from './screens.ts';

const { usdc, solana, open } = PAYMENTS;
const HASH_OR_SUI_ADDRESS = `0x${'ab'.repeat(32)}`;
const DIGEST_OR_SOLANA_ADDRESS = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

async function saveFile(page: Page, buttonName: string): Promise<{ readonly name: string; readonly path: string }> {
  const [download] = await Promise.all([page.waitForEvent('download'), button(page, buttonName).click()]);
  return { name: download.suggestedFilename(), path: await download.path() };
}

test('looks up transactions and falls back cleanly to address routes', async ({ page }) => {
  async function lookUp(text: string): Promise<void> {
    await page.goto('/x');
    await page.getByRole('textbox', { name: 'Payment link, id, transaction hash or address' }).fill(text);
    await button(page, 'Look up').click();
  }

  for (const [headline, block] of [
    ['Confirmed on Base', NEWEST_BLOCK],
    ['Pending on Base', NEWEST_BLOCK + 1],
  ] as const) {
    await test.step(`${headline} in block ${String(block)}`, async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const transaction = { network: BASE, to: usdc.deposit.address, block };
      await mockNetworks(page, { transactions: { [HASH_OR_SUI_ADDRESS]: transaction } });

      await lookUp(HASH_OR_SUI_ADDRESS);

      await expect(page.getByTestId('tx-lookup-result')).toContainText(headline);
      await expect(page).toHaveURL('/x');
    });
  }

  await test.step('Solana address fallback when no transaction matches', async () => {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await mockNetworks(page);

    await lookUp(DIGEST_OR_SOLANA_ADDRESS);

    await expect(page).toHaveURL(`/x/addr/solana/${DIGEST_OR_SOLANA_ADDRESS}`);
  });

  for (const [headline, mode] of [
    ['Transaction not found', 'healthy'],
    ["Can't reach the networks right now", 'silent'],
  ] as const) {
    await test.step(`visitor chooses address after "${headline}"`, async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      await mockNetworks(page, { mode });

      await lookUp(HASH_OR_SUI_ADDRESS);
      await expect(page.getByTestId('tx-lookup-result')).toContainText(headline);
      await page.getByRole('link', { name: 'Open it as an address' }).click();

      await expect(page).toHaveURL(`/x/addr/sui/${HASH_OR_SUI_ADDRESS}`);
    });
  }
});

test.describe('the watch list', () => {
  const watched = (page: Page) => page.getByRole('list', { name: 'Watch list' }).getByRole('link');
  const isEmpty = (page: Page) => expect(page.getByText('Nothing on your watch list yet')).toBeVisible();

  test.beforeEach(({ page }) => mockNetworks(page));

  test('keeps a payment in this browser until the visitor removes it', async ({ page }) => {
    await page.goto(`/x/${usdc.id}`);
    await page.getByRole('textbox', { name: 'Label (optional)' }).fill('Order 2039');
    await button(page, 'Watch').click();
    await expect(page.getByRole('heading', { name: 'On your watch list' })).toBeVisible();

    await page.goto('/x');
    await expect(watched(page)).toHaveText(['Order 2039']);
    await button(page, 'Remove from the watch list').click();
    await isEmpty(page);

    await page.reload();
    await isEmpty(page);
  });

  test('moves to another browser as a file, in the same order', async ({ page, browser }) => {
    await page.goto('/x');
    await page.getByText('Import a list or a recovery kit', { exact: true }).click();
    const rows = ['id,label', `${usdc.id},"Order ""2039"", first"`, `${solana.id},Order 2040`, open.id];
    await page.getByRole('textbox', { name: 'Or paste its contents' }).fill(rows.join('\n'));
    await button(page, 'Import').click();
    const names = ['Order "2039", first', 'Order 2040', open.ref];
    await expect(watched(page)).toHaveText(names);

    for (const [format, name] of [
      ['Download as JSON', 'zkpay-watch-list.json'],
      ['Download as CSV', 'zkpay-watch-list.csv'],
    ] as const) {
      const file = await saveFile(page, format);
      expect(file.name).toBe(name);

      const other = await browser.newPage();
      await mockNetworks(other);
      await other.goto(new URL('/x', page.url()).href);
      await isEmpty(other);
      await other.getByText('Import a list or a recovery kit', { exact: true }).click();
      const [chooser] = await Promise.all([
        other.waitForEvent('filechooser'),
        button(other, 'Choose a file').click(),
      ]);
      await chooser.setFiles(file.path);
      await expect(watched(other)).toHaveText(names);
      await other.close();
    }
  });
});

test('a record leaves the browser as a file and as a QR code, both of which hold the whole id', async ({ page }) => {
  const { id, ref, digest, deposit } = usdc;
  await mockNetworks(page);
  await page.goto(`/x/${id}#view=export`);

  expect(await scanQrCode(page.getByRole('img', { name: 'QR code of the payment id' }))).toBe(id.toUpperCase());

  const { name, path } = await saveFile(page, 'Download the record');
  expect(name).toBe(`zkpay-${ref}.json`);
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({
    version: 1,
    id,
    ref,
    digest,
    network: BASE,
    address: deposit.address,
  });
});
