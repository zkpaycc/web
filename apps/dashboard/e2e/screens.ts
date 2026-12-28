import { expect, type Page } from '@playwright/test';
import { actionText } from '../test/fake-texts.ts';
import type { FakeApi } from '../test/fake-api.ts';
import { MY_ADDRESSES, destinationRow, paymentWith, transferOf } from '../test/payments.ts';
import type { EvmTestWallet } from '../test/wallets.ts';

export interface DashboardScreen {
  readonly name: string;
  readonly show: (page: Page, api: FakeApi, wallet: EvmTestWallet) => Promise<void>;
}

const PAID_PAYMENT = await paymentWith({ amount: '25000000' });
const OVERPAID_PAYMENT = {
  ...PAID_PAYMENT,
  status: 'paid' as const,
  exceptions: ['overpaid'],
  received: { confirmed: '30000000', pending: '0' },
  transfers: [transferOf(PAID_PAYMENT, '30000000')],
};

async function signIn(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();
}

async function seedMerchant(api: FakeApi, wallet: EvmTestWallet, origin: string, withData = true) {
  const merchant = api.addMerchant({
    owner: { family: 'eip155', address: wallet.address },
    destinations: [],
    payments: withData ? [OVERPAID_PAYMENT] : [],
  });
  const signedText = actionText(
    'destination.set',
    { family: 'eip155', destination: MY_ADDRESSES.eip155, replaces: null },
    {
      destination: () => {
        throw new Error('Unexpected destination lookup');
      },
      teamWallet: () => {
        throw new Error('Unexpected team wallet lookup');
      },
    },
    { id: merchant.id, display_name: merchant.displayName },
    { origin, nonce: 'a1'.repeat(48), issuedAt: '2026-12-01T10:00:00Z' },
  );
  const ownerSignature = await wallet.signInAdvance(signedText);
  merchant.destinations.push(
    destinationRow('eip155', {
      owner_signature: ownerSignature,
      signed_text: signedText,
      signed_by: `eip155:1:${wallet.address.toLowerCase()}`,
    }),
  );
  if (withData) {
    merchant.apiKeys.push({
      id: 'key_1',
      name: 'Backend server',
      prefix: 'abcd1234',
      scopes: ['payments:read', 'payments:write'],
      test_mode: true,
      created_at: '2026-12-20T10:00:00Z',
      last_used_at: null,
      revoked_at: null,
    });
    merchant.endpoints.push({
      id: 'wh_1',
      url: 'https://api.example.com/webhooks/zkpay',
      pending_url: null,
      types: null,
      status: 'active',
      envelope_version: 1,
      failing_since: null,
      disabled_at: null,
      created_at: '2026-12-20T10:00:00Z',
      updated_at: '2026-12-20T10:00:00Z',
    });
  }
  return merchant;
}

function signedInScreen(
  name: string,
  path: string,
  heading: string,
  options: {
    readonly withData?: boolean;
    readonly then?: (page: Page) => Promise<void>;
  } = {},
): DashboardScreen {
  return {
    name,
    show: async (page, api, wallet) => {
      await page.goto(path);
      const origin = new URL(page.url()).origin;
      await seedMerchant(api, wallet, origin, options.withData ?? true);
      await page.getByRole('button', { name: 'Sign in with EVM wallet', exact: true }).click();
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
      await options.then?.(page);
    },
  };
}

export const SCREENS: readonly DashboardScreen[] = [
  {
    name: 'sign in',
    show: async (page) => {
      await page.goto('/');
      await expect(page.getByRole('heading', { level: 1, name: 'Sign in to zkpay Dashboard' })).toBeVisible();
    },
  },
  {
    name: 'create account',
    show: async (page) => {
      await signIn(page, '/');
      await expect(page.getByRole('heading', { level: 1, name: 'Create merchant account' })).toBeVisible();
    },
  },
  {
    name: 'onboarding step 1',
    show: async (page, api, wallet) => {
      api.addMerchant({ owner: { family: 'eip155', address: wallet.address }, destinations: [] });
      await signIn(page, '/');
      await expect(
        page.getByRole('heading', { level: 1, name: 'Step 1 of 2: Set your destinations' }),
      ).toBeVisible();
    },
  },
  signedInScreen('home', '/', 'Home'),
  signedInScreen('home in test mode', '/test', 'Home, test mode'),
  signedInScreen('payments', '/test/payments', 'Payments'),
  signedInScreen('payments empty', '/payments', 'Payments', { withData: false }),
  signedInScreen('payment detail', `/test/payments/${OVERPAID_PAYMENT.id}`, `Payment ${OVERPAID_PAYMENT.ref}`),
  signedInScreen('payment detail with refund open', `/test/payments/${OVERPAID_PAYMENT.id}`, `Payment ${OVERPAID_PAYMENT.ref}`, {
    then: async (page) => {
      await page.getByRole('button', { name: 'Refund this payment', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Review the refund', exact: true })).toBeVisible();
    },
  }),
  signedInScreen('forwards', '/test/forwards', 'Forwards'),
  signedInScreen('exceptions', '/test/exceptions', 'Exceptions'),
  signedInScreen('links', '/test/links', 'Payment links'),
  signedInScreen('new link in test mode', '/test/links/new', 'Create a payment link', {
    then: async (page) => {
      await expect(page.getByRole('button', { name: 'Create the link', exact: true })).toBeVisible();
    },
  }),
  signedInScreen('new link in live mode', '/links/new', 'Create a payment link'),
  signedInScreen('webhooks', '/webhooks', 'Webhooks'),
  signedInScreen('webhook detail', '/webhooks/wh_1', 'Webhook endpoint'),
  signedInScreen('API keys in test mode', '/test/developers/keys', 'API keys, test mode'),
  signedInScreen('destinations', '/settings/destinations', 'Destinations'),
  signedInScreen('destination history', '/settings/destinations/history', 'Destination history'),
  signedInScreen('team', '/settings/team', 'Team'),
  signedInScreen('payment settings', '/settings/payments', 'Payment settings'),
  signedInScreen('recovery kit', '/test/settings/recovery-kit', 'Recovery kit'),
  signedInScreen('not found', '/no-such-page', 'There is no such page'),
  signedInScreen('display settings dialog', '/test', 'Home, test mode', {
    then: async (page) => {
      await page.getByRole('button', { name: 'Display settings', exact: true }).click();
      await expect(page.getByRole('dialog', { name: 'Display settings' })).toHaveCSS('opacity', '1');
    },
  }),
];
