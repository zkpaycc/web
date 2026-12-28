import { expect, type Page } from '@playwright/test';
import { NETWORKS } from '@zkpay/registry';
import type { MintedId } from '@zkpay/sdk/mint';
import { pressTab, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { ZKPAY_API, mockNetworks, type NetworkOptions } from './network.ts';
import { PAYMENTS, WITH_ZKPAY, button, shownAddress } from './screens.ts';
import { SENT_HASH, installWallet } from './wallet.ts';

const { usdc, solana, sui } = PAYMENTS;
const USDC_ON_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';

async function openCheckout(page: Page, payment: MintedId, options: NetworkOptions = {}): Promise<void> {
  await mockNetworks(page, options);
  await page.goto(`/p/${payment.id}`);
}

const qrCode = (page: Page) => page.locator('[data-slot="qr-image"]');

test('a wallet is asked for one plain transfer to the payment address, and never for a signature', async ({ page }) => {
  const walletCalls = await installWallet(page, 'TestMask');
  await openCheckout(page, usdc);

  await button(page, 'Pay 25.00 USDC with TestMask').click();

  await expect(page.getByRole('heading', { name: 'Sent from TestMask' })).toBeVisible();
  await expect(page.getByRole('link', { name: '0x1111...1111' })).toHaveAttribute(
    'href',
    `https://basescan.org/tx/${SENT_HASH}`,
  );
  const calls = await walletCalls();
  const paymentAddress = usdc.deposit.address.slice(2).toLowerCase().padStart(64, '0');
  const amount = (25_000_000).toString(16).padStart(64, '0');
  expect(calls.filter(({ method }) => method === 'eth_sendTransaction').map(({ params }) => params)).toEqual([
    [expect.objectContaining({ to: USDC_ON_BASE, data: `0xa9059cbb${paymentAddress}${amount}` })],
  ]);
  expect(calls.filter(({ method }) => /sign/i.test(method))).toEqual([]);
});

test.describe('the camera of a phone reads from the QR code', () => {
  const REQUEST = `ethereum:${USDC_ON_BASE}@8453/transfer?address=${usdc.deposit.address}&uint256=25000000`;

  test('the whole request on Base, or only the address for a wallet that has trouble with it', async ({ page }) => {
    await openCheckout(page, usdc);

    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'M');
    expect(await scanQrCode(qrCode(page))).toBe(REQUEST);

    await button(page, 'Show address-only QR').click();

    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'H');
    expect(await scanQrCode(qrCode(page))).toBe(usdc.deposit.address);
  });

  for (const [network, payment] of [
    ['Solana', solana],
    ['Sui', sui],
  ] as const) {
    test(`the address on ${network}`, async ({ page }) => {
      await openCheckout(page, payment);

      expect(await scanQrCode(qrCode(page))).toBe(payment.deposit.address);
    });
  }

  test('the same in the dark theme, on a phone that shows it to another one', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.setViewportSize({ width: 360, height: 740 });
    await openCheckout(page, usdc);

    await button(page, 'QR code for another device').click();

    expect(await scanQrCode(qrCode(page))).toBe(REQUEST);
  });
});

test.describe('the payer is stopped', () => {
  test.afterEach(async ({ page }) => {
    await expect(page.locator('[data-pay-control], [data-slot="address-block"]')).toHaveCount(0);
  });

  test('when a source on the network names another address', async ({ page }) => {
    await openCheckout(page, usdc, { mode: 'disagreeing' });

    const stop = page.getByRole('alert');
    await expect(stop).toContainText("Don't pay");
    await expect(stop).toContainText("The address from the Base network doesn't match");
    await expect(stop).toContainText('Answered by: base-rpc.publicnode.com');
  });

  for (const [network, payment] of [
    ['Solana', solana],
    ['Sui', sui],
  ] as const) {
    test(`when somebody has replaced the zkpay contract on ${network}`, async ({ page }) => {
      await openCheckout(page, payment, { mode: 'replaced-contracts' });

      await expect(page.getByRole('alert')).toContainText("This link doesn't use the zkpay contract.");
      await expect(page.getByText(payment.deposit.address)).toHaveCount(0);
    });
  }
});

test('a payer whose network source is down can choose another one', async ({ page }) => {
  const OWN_SOURCE = 'https://rpc.example.test/base';
  await openCheckout(page, usdc, { mode: 'silent', healthyHost: 'rpc.example.test' });
  await expect(page.getByRole('alert')).toContainText('Not cross-checked yet');
  await expect(page.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeVisible();

  await button(page, 'Change network source').click();
  await page.getByRole('radio', { name: 'Another source' }).click();
  await page.getByRole('textbox', { name: 'URL of the source' }).fill(OWN_SOURCE);
  await button(page, 'Use this source').click();

  await expect(shownAddress(page)).toHaveText(usdc.deposit.address);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the page shows a payment the moment zkpay hears of it', async ({ page }) => {
  const waiting = paymentAnswer(usdc);
  const { announce } = await mockNetworks(page, { registered: waiting });
  await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
  await expect(page.getByText('Waiting for your payment')).toBeVisible();

  await announce({
    ...waiting,
    status: 'paid',
    received: { confirmed: '25000000', pending: '0' },
    transfers: [transferAnswer('25000000')],
  });

  await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
});

for (const [network, payment, txHash] of [
  ['Solana', solana, '1'.repeat(64)],
  ['Sui', sui, '1'.repeat(32)],
] as const) {
  test(`keeps the receipt of a paid ${network} payment when the network later goes silent`, async ({ page }) => {
    const paid = paymentAnswer(payment, {
      status: 'paid',
      received: { confirmed: '25000000', pending: '0' },
      transfers: [transferAnswer('25000000')],
    });
    await mockNetworks(page, { registered: paid });
    await page.goto(`${WITH_ZKPAY}/p/${payment.id}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();

    await page.route('**/*', (route) => {
      const { hostname } = new URL(route.request().url());
      if (hostname === '127.0.0.1' || route.request().url().startsWith(ZKPAY_API)) return route.fallback();
      return route.fulfill({ status: 503, json: { error: 'down' } });
    });

    await button(page, 'Problem with your payment?').click();
    await button(page, 'I sent it, but nothing shows').click();
    await page.getByRole('textbox', { name: /Transaction/i }).fill(txHash);
    await button(page, 'Check transaction').click();
    await button(page, 'Change network source').click();
    await page.getByRole('radio', { name: 'Another source' }).click();
    await page.getByRole('textbox', { name: 'URL of the source' }).fill('https://silent.example.test/rpc');
    await button(page, 'Use this source').click();

    await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
    await expect(page.locator('[data-pay-control]')).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1, name: /Send 25\.00/ })).toHaveCount(0);
  });
}

test.describe('the problem solver', () => {
  const ON_ANOTHER_NETWORK = `0x${'aa'.repeat(32)}`;
  const FAILED = `0x${'bb'.repeat(32)}`;
  const TO_SOMEBODY_ELSE = `0x${'cc'.repeat(32)}`;
  const { address } = usdc.deposit;

  test.beforeEach(async ({ page }) => {
    await openCheckout(page, usdc, {
      balance: 0n,
      transactions: {
        [ON_ANOTHER_NETWORK]: { network: NETWORKS.ETHEREUM, to: address },
        [FAILED]: { network: NETWORKS.BASE, to: address, hasFailed: true },
        [TO_SOMEBODY_ELSE]: { network: NETWORKS.BASE, to: `0x${'99'.repeat(20)}` },
      },
    });
    await button(page, 'Problem with your payment?').click();
  });

  test('explains what became of a transaction, and leads to the record of the payment', async ({ page }) => {
    await button(page, 'I sent it, but nothing shows').click();
    const answer = page.getByTestId('tx-lookup-result');

    for (const [hash, status, explanation] of [
      [ON_ANOTHER_NETWORK, 'wrong_network', 'Sent on Ethereum instead of Base'],
      [FAILED, 'failed', 'moved no money'],
      [TO_SOMEBODY_ELSE, 'not_seen', 'We see no money in it going to the payment address.'],
    ] as const) {
      await page.getByRole('textbox', { name: 'Transaction hash (TxID)' }).fill(hash);
      await button(page, 'Check transaction').click();
      await expect(answer).toHaveAttribute('data-tx-status', status);
      await expect(answer).toContainText(explanation);
    }

    await page.getByRole('link', { name: 'Read-only record' }).click();
    await expect(page).toHaveURL(`/x/${usdc.id}`);
    await expect(page.getByRole('heading', { level: 1, name: /^Payment record/ })).toBeVisible();
  });

  test('takes the focus along while the payer goes to an answer and back', async ({ page }) => {
    await button(page, "It's stuck at the payment address").press('Enter');
    await expect(page.getByRole('heading', { name: "It's stuck at the payment address" })).toBeFocused();
    await pressTab(page);
    await expect(button(page, 'Close')).toBeFocused();

    await button(page, 'Back to the list').press('Enter');
    await expect(page.getByRole('heading', { name: 'Problem with your payment?' })).toBeFocused();
  });
});
