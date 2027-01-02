import { expect, type Page } from '@playwright/test';
import { NETWORKS } from '@zkpay/registry';
import type { MintedId } from '@zkpay/sdk/mint';
import { pressTab, scanQrCode, test } from '@zkpay/ui/browser-checks';
import { readPaymentTerms } from '../src/pipeline.ts';
import { paymentAnswer, transferAnswer } from '../test/payment-answer.ts';
import { ZKPAY_API, mockNetworks, type NetworkOptions } from './network.ts';
import { PAYMENTS, PHONE, WITH_ZKPAY, button, qrCode, shownAddress } from './screens.ts';
import { SENT_HASH, installWallet } from './wallet.ts';

const { usdc, solana, sui } = PAYMENTS;
const USDC_ON_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
const USDC_REQUEST = `ethereum:${USDC_ON_BASE}@8453/transfer?address=${usdc.deposit.address}&uint256=25000000`;

async function openCheckout(page: Page, payment: MintedId, options: NetworkOptions = {}): Promise<void> {
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await mockNetworks(page, options);
  await page.goto(`/p/${payment.id}`);
}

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

test('phone camera reads QR codes across Base, Solana and Sui', async ({ page }) => {
  await test.step('Base defaults to lowercase On phone URL, switches to Wallet QR and address-only fallback', async () => {
    await openCheckout(page, usdc);
    const expectedPhoneUrl = `${new URL(page.url()).origin.toLowerCase()}/p/${usdc.id.toLowerCase()}`;
    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'M');
    expect(await scanQrCode(qrCode(page))).toBe(expectedPhoneUrl);

    await button(page, 'Wallet QR').click();
    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'M');
    expect(await scanQrCode(qrCode(page))).toBe(USDC_REQUEST);

    await button(page, 'Show address-only QR').click();
    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'H');
    expect(await scanQrCode(qrCode(page))).toBe(usdc.deposit.address);

    await button(page, 'On phone').click();
    await expect(qrCode(page)).toHaveAttribute('data-qr-ecc', 'M');
    expect(await scanQrCode(qrCode(page))).toBe(expectedPhoneUrl);
  });

  for (const [network, payment] of [
    ['Solana', solana],
    ['Sui', sui],
  ] as const) {
    await test.step(`address on ${network}`, async () => {
      await openCheckout(page, payment);
      const expectedPhoneUrl = `${new URL(page.url()).origin.toLowerCase()}/p/${payment.id.toLowerCase()}`;
      expect(await scanQrCode(qrCode(page))).toBe(expectedPhoneUrl);
      await button(page, 'Wallet QR').click();
      expect(await scanQrCode(qrCode(page))).toBe(payment.deposit.address);
    });
  }
});

test.describe('on a phone with the dark theme', () => {
  test.use({ ...PHONE, colorScheme: 'dark' });

  test('another device reads the folded QR code', async ({ page }) => {
    await openCheckout(page, usdc);
    await button(page, 'QR code for another device').click();
    expect(await scanQrCode(qrCode(page))).toBe(USDC_REQUEST);
  });
});

test('stops the payer when a source names another address on Base, or shows other code on Solana and Sui', async ({ page }) => {
  await test.step('another address on Base', async () => {
    await openCheckout(page, usdc, { mode: 'disagreeing' });
    const stop = page.getByRole('alert');
    await expect(stop).toContainText("Don't pay");
    await expect(stop).toContainText("The address from the Base network doesn't match");
    await expect(stop).toContainText('Answered by: base-rpc.publicnode.com');
    await expect(page.locator('[data-pay-control], [data-slot="address-block"]')).toHaveCount(0);
  });

  for (const [network, payment, host] of [
    ['Solana Devnet', solana, 'api.devnet.solana.com'],
    ['Sui Testnet', sui, 'graphql.testnet.sui.io'],
  ] as const) {
    await test.step(`other code on ${network}`, async () => {
      await openCheckout(page, payment, { mode: 'other-code' });
      const stop = page.getByRole('alert');
      await expect(stop).toContainText(`A source for the ${network} network doesn't confirm the zkpay contract`);
      await expect(stop).toContainText(host);
      await expect(button(page, 'Change network source')).toBeVisible();
      await expect(page.getByText(payment.deposit.address)).toHaveCount(0);
      await expect(page.locator('[data-pay-control], [data-slot="address-block"]')).toHaveCount(0);
    });
  }
});

test('a payer whose network source is down can choose another one', async ({ page }) => {
  const OWN_SOURCE = 'https://rpc.example.test/base';
  await openCheckout(page, usdc, { mode: 'silent', ownSource: { url: OWN_SOURCE, caip2: NETWORKS.BASE } });
  await expect(page.getByRole('alert')).toContainText('Not cross-checked yet');
  await expect(page.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeVisible();

  await button(page, 'Change network source').click();
  await page.getByRole('radio', { name: 'Another source' }).click();
  await page.getByRole('textbox', { name: 'URL of the source' }).fill(OWN_SOURCE);
  await button(page, 'Use this source').click();

  await expect(shownAddress(page)).toHaveText(usdc.deposit.address);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('updates live over WebSocket and keeps paid Solana and Sui receipts when the network later goes silent', async ({
  page,
}) => {
  await test.step('live WebSocket update on Base', async () => {
    const waiting = paymentAnswer(usdc);
    const { announce } = await mockNetworks(page, { registered: waiting });
    await page.goto(`${WITH_ZKPAY}/p/${usdc.id}`);
    await expect(page.getByText('Waiting for your payment')).toBeVisible();

    await announce({
      ...waiting,
      sequence: 2,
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
    await test.step(`paid ${network} receipt survives silent RPC`, async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const reading = readPaymentTerms(payment.id);
      if (!reading.ok) throw new Error(reading.stop.kind);
      const { display, destination } = reading.terms;
      const paid = paymentAnswer(payment, {
        network: display.caip2,
        asset: display.caip19,
        destination: `${display.caip2}:${destination}`,
        status: 'paid',
        received: { confirmed: '25000000', pending: '0' },
        transfers: [transferAnswer('25000000', { network: display.caip2, asset: display.caip19 })],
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
      await button(page, 'Use this source').click();

      await expect(page.getByRole('heading', { level: 1, name: 'Paid in full' })).toBeVisible();
      await expect(page.locator('[data-pay-control]')).toHaveCount(0);
      await expect(page.getByRole('heading', { level: 1, name: /Send 25\.00/ })).toHaveCount(0);
    });
  }
});

test('the problem solver manages focus, explains transactions, and links to the payment record', async ({ page }) => {
  const ON_ANOTHER_NETWORK = `0x${'aa'.repeat(32)}`;
  const FAILED = `0x${'bb'.repeat(32)}`;
  const TO_SOMEBODY_ELSE = `0x${'cc'.repeat(32)}`;
  const { address } = usdc.deposit;

  await openCheckout(page, usdc, {
    balance: 0n,
    transactions: {
      [ON_ANOTHER_NETWORK]: { network: NETWORKS.ETHEREUM, to: address },
      [FAILED]: { network: NETWORKS.BASE, to: address, hasFailed: true },
      [TO_SOMEBODY_ELSE]: { network: NETWORKS.BASE, to: `0x${'99'.repeat(20)}` },
    },
  });
  await button(page, 'Problem with your payment?').click();

  await test.step('keyboard focus moves between answer and list', async () => {
    await button(page, "It's stuck at the payment address").press('Enter');
    await expect(page.getByRole('heading', { name: "It's stuck at the payment address" })).toBeFocused();
    await pressTab(page);
    await expect(button(page, 'Close')).toBeFocused();

    await button(page, 'Back to the list').press('Enter');
    await expect(page.getByRole('heading', { name: 'Problem with your payment?' })).toBeFocused();
  });

  await test.step('explains wrong-network, failed and unmatched transactions and opens record', async () => {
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
});
