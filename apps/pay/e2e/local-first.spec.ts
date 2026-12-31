import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { test } from '@zkpay/ui/browser-checks';
import { formatPayHref, type PayStateParams } from '../src/router.ts';
import { MERCHANT } from '../test/payments.ts';
import { mockNetworks } from './network.ts';
import { PAYMENTS, WITH_ZKPAY, shownAddress } from './screens.ts';

const { usdc, solana, sui } = PAYMENTS;
const SINGLE_FILE = pathToFileURL(path.resolve(import.meta.dirname, '../dist-mirror/index.html')).href;

const ARTIFACTS = [
  { artifact: 'the hosted page', root: '', isMirror: false, isZkpayDown: false },
  { artifact: 'the hosted page while zkpay is down', root: WITH_ZKPAY, isMirror: false, isZkpayDown: true },
  { artifact: 'the single file on a disk', root: SINGLE_FILE, isMirror: true, isZkpayDown: false },
];

const LOCAL_PARTS = {
  record: ['summary', 'payment-address', 'bound-destination', 'balances', 'history', 'receive-card', 'anatomy'],
  forward: ['header', 'summary-sheet', 'asset-actions', 'recovery-panel'],
};

for (const { artifact, root, isMirror, isZkpayDown } of ARTIFACTS) {
  test(`${artifact} works without zkpay across Base, Solana, Sui and link creation`, async ({ page }) => {
    const hrefOf = (route: string, state?: Partial<PayStateParams>): string =>
      root + formatPayHref(route, state, isMirror);
    const address = shownAddress(page).first();

    for (const [network, { id, deposit }] of Object.entries({ Base: usdc, Solana: solana, Sui: sui })) {
      await test.step(network, async () => {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        const tokenAccount = String(deposit.extras['depositAta']);
        const { zkpayRequests } = await mockNetworks(page, { isZkpayDown, balance: 20_000_000n, tokenAccount });

        const response = await page.goto(hrefOf(`/p/${id}`));
        await expect(address).toHaveText(deposit.address);

        if (root === '' && network === 'Base') {
          const headers = response?.headers() ?? {};
          expect(headers['content-security-policy']).toContain("script-src 'self';");
          expect(headers['content-security-policy']).toContain("style-src 'self';");
          expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
          expect(headers).toMatchObject({
            'x-content-type-options': 'nosniff',
            'x-frame-options': 'DENY',
            'referrer-policy': 'no-referrer',
          });
        }

        await page.goto(hrefOf(`/x/${id}`));
        await expect(address).toHaveText(deposit.address);
        for (const part of LOCAL_PARTS.record) {
          await expect(page.getByTestId(`explorer-record-${part}`)).toHaveAttribute('data-source', 'local');
        }

        await page.goto(hrefOf(`/x/${id}`, { area: 'forward' }));
        for (const part of LOCAL_PARTS.forward) {
          await expect(page.getByTestId(`explorer-forward-${part}`)).toHaveAttribute('data-source', 'local');
        }

        expect(zkpayRequests).toEqual([]);
      });
    }

    await test.step('create a payment link', async () => {
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      const { zkpayRequests } = await mockNetworks(page, { isZkpayDown });

      await page.goto(hrefOf('/new'));
      await page.getByRole('textbox', { name: 'Your address' }).fill(MERCHANT);
      await page.getByRole('button', { name: 'Create payment link' }).click();

      await expect(page.getByRole('heading', { name: 'Your payment link is ready' })).toBeVisible();
      expect(zkpayRequests).toEqual([]);
    });

    if (root === '') {
      await test.step('uppercase QR links and fragment links open on the hosted page', async () => {
        await page.unrouteAll({ behavior: 'ignoreErrors' });
        await mockNetworks(page);
        await page.goto(`/P/${usdc.id.toUpperCase()}`);
        await expect(page.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeVisible();
        await expect(page).toHaveURL(`/p/${usdc.id}`);

        await page.goto(`/#/p/${usdc.id}`);
        await expect(page.getByRole('heading', { level: 1, name: 'Send 25.00 USDC' })).toBeVisible();
      });
    }

    if (isMirror) {
      await test.step('single file enforces hash-based CSP', async () => {
        await page.goto(`${SINGLE_FILE}#/x`);
        const policy = page.locator('meta[http-equiv="Content-Security-Policy"]');
        await expect(policy).toHaveAttribute('content', /script-src 'sha256-[^']+'; style-src 'sha256-[^']+';/);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      });
    }
  });
}
