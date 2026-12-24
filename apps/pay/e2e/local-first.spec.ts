import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { FORWARD_LOCAL } from '../src/explorer/forward/sources.ts';
import { RECORD_LOCAL } from '../src/explorer/record/sources.ts';
import { getE2eGoldenIds, installLocalFirstNetwork } from './fixtures.ts';

test.describe('TEST-04 & SEC-06: Local-first gate, security headers, and mirror routes', () => {
  test('serves strict security headers and static OG metadata on /p/<id> with ZERO zkpay requests', async ({
    page,
  }) => {
    const ids = await getE2eGoldenIds();
    const net = await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
    });

    const response = await page.goto(`/p/${ids.evmBaseUsdc.id}`);
    expect(response).not.toBeNull();
    const headers = response?.headers() ?? {};
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(headers['content-security-policy']).toContain("script-src 'self'");
    expect(headers['content-security-policy']).not.toContain('unsafe-inline');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('no-referrer');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['permissions-policy']).toContain('camera=()');

    await expect(page.locator('meta[property="og:title"]')).toHaveAttribute('content', /zkpay/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute('content', 'summary');

    await expect(page.getByText('Contract verified')).toBeVisible();
    await expect(page.getByText('Send 25.00 USDC')).toBeVisible();
    await expect(page.getByText(ids.evmBaseUsdc.id)).toHaveCount(0);

    // Open Payment details drawer -> reveals full destination & non-vouching note
    await page.getByRole('button', { name: 'Payment details' }).first().click();
    await expect(page.getByText('Final destination - do not send directly here.')).toBeVisible();
    await expect(page.getByText(/doesn't verify who controls the recipient address/)).toBeVisible();

    net.assertZeroZkpayRequests();
  });

  test('canonicalizes uppercase /P/<ID> route and renders /#/p/<id>, /x/<id>, /x/<id>#area=forward, /create, /o# offline', async ({
    page,
  }) => {
    const ids = await getE2eGoldenIds();
    const net = await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
    });

    // Uppercase printed QR route canonicalizes via history.replaceState
    await page.goto(`/P/${ids.evmBaseUsdc.id.toUpperCase()}`);
    await expect(page.getByText('Contract verified')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/p/${ids.evmBaseUsdc.id}$`));

    // Mirror fragment route
    await page.goto(`/#/p/${ids.evmBaseUsdc.id}`);
    await expect(page.getByText('Send 25.00 USDC')).toBeVisible();

    // Explorer Record: all RECORD_LOCAL testids present with data-source="local" and zero wallet connect buttons
    await page.goto(`/x/${ids.evmBaseUsdc.id}`);
    await expect(page.getByRole('heading', { name: 'Payment Record' })).toBeVisible();
    for (const name of RECORD_LOCAL) {
      const el = page.getByTestId(`explorer-record-${name}`);
      await expect(el).toBeVisible();
      await expect(el).toHaveAttribute('data-source', 'local');
    }
    await expect(page.getByRole('button', { name: /Connect wallet/i })).toHaveCount(0);

    // Explorer Forward: all FORWARD_LOCAL testids present with data-source="local"
    await page.goto(`/x/${ids.evmBaseUsdc.id}#area=forward`);
    await expect(page.getByText('Merchant & Recovery Forward Tool')).toBeVisible();
    for (const name of FORWARD_LOCAL) {
      const el = page.getByTestId(`explorer-forward-${name}`);
      await expect(el).toBeVisible();
      await expect(el).toHaveAttribute('data-source', 'local');
    }

    // Solana and Sui checkout routes render cleanly offline from zkpay
    await page.goto(`/p/${ids.solanaUsdc.id}`);
    await expect(page.getByText('Pay 25.00 USDC on Solana')).toBeVisible();
    await expect(page.getByText('Contract verified')).toBeVisible();

    await page.goto(`/p/${ids.suiUsdc.id}`);
    await expect(page.getByText('Pay 25.00 USDC on Sui')).toBeVisible();
    await expect(page.getByText('Contract verified')).toBeVisible();

    // Create & Order routes
    await page.goto('/create');
    await expect(page.getByRole('heading', { name: /Create a payment link/ })).toBeVisible();

    await page.goto(`/o#${ids.evmBaseUsdc.id},${ids.evmEthUsdcAltDest.id}`);
    await expect(page.getByRole('heading', { name: 'Choose how to pay' })).toBeVisible();
    await expect(page.getByText(/This option pays a different recipient/)).toBeVisible();

    net.assertZeroZkpayRequests();
  });

  test('stops the payer when a Solana or Sui ID names a replaced contract', async ({ page }) => {
    const ids = await getE2eGoldenIds();
    await installLocalFirstNetwork(page, { mode: 'replaced-contracts' });

    for (const { id, deposit } of [ids.solanaUsdc, ids.suiUsdc]) {
      await page.goto(`/p/${id}`);
      await expect(page.getByRole('heading', { name: "Don't pay" })).toBeVisible();
      await expect(
        page.getByText("This link doesn't use the zkpay contract. Don't pay."),
      ).toBeVisible();
      await expect(page.locator('[data-pay-control], .zk-qr-card')).toHaveCount(0);
      await expect(page.getByText(deposit.address)).toHaveCount(0);
    }
  });

  test('renders deterministic single-file mirror HTML from file:// with zero unsafe-inline CSP and zero zkpay requests', async ({
    page,
  }) => {
    const mirrorHtmlPath = path.resolve(import.meta.dirname, '../dist-mirror/index.html');
    test.skip(!fs.existsSync(mirrorHtmlPath), 'dist-mirror/index.html not built yet');

    const ids = await getE2eGoldenIds();
    const net = await installLocalFirstNetwork(page, {
      evmDepositAddress: ids.evmBaseUsdc.deposit.address,
    });

    const mirrorUrl = `${pathToFileURL(mirrorHtmlPath).href}#/p/${ids.evmBaseUsdc.id}`;
    await page.goto(mirrorUrl);
    await expect(page.getByText('Contract verified')).toBeVisible();
    await expect(page.getByText('Send 25.00 USDC')).toBeVisible();

    const metaCsp = await page
      .locator('meta[http-equiv="Content-Security-Policy"]')
      .getAttribute('content');
    expect(metaCsp).toContain('sha256-');
    expect(metaCsp).not.toContain('unsafe-inline');

    net.assertZeroZkpayRequests();
  });
});
