import { expect, type Locator, type Page } from '@playwright/test';
import { expectAccessible, scanQrCode } from '@zkpay/ui/browser-checks';
import { destinationRow, MY_ADDRESSES, paymentWith, transferOf } from '../test/payments.ts';
import { EvmTestWallet } from '../test/wallets.ts';
import { test } from './fixtures.ts';

const NEW_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

const heading = (page: Page, name: string): Locator => page.getByRole('heading', { name });

const press = (page: Page, name: string): Promise<void> =>
  page.getByRole('button', { name, exact: true }).click();

const follow = (page: Page, name: string): Promise<void> =>
  page.getByRole('link', { name, exact: true }).first().click();

async function signIn(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await press(page, 'Sign in with EVM wallet');
}

async function checkA11y(page: Page, browserName: string): Promise<void> {
  if (browserName === 'chromium') await expectAccessible(page);
}

const accountOf = ({ address }: EvmTestWallet) => ({
  owner: { family: 'eip155', address },
  destinations: [destinationRow()],
});

test('a new merchant confirms an address with one signature and shares a payment link', async ({
  page,
  extension,
  browserName,
}) => {
  await page.goto('/');
  await checkA11y(page, browserName);
  await press(page, 'Sign in with EVM wallet');

  await expect(heading(page, 'Create merchant account')).toBeVisible();
  await page.getByLabel('Business or display name').fill('Acme Goods');
  await checkA11y(page, browserName);
  await press(page, 'Create merchant account');

  await expect(heading(page, 'Set your test destinations')).toBeVisible();
  await checkA11y(page, browserName);
  await press(page, 'Confirm with one signature');
  await expect(page.getByRole('dialog')).toContainText(extension.wallet.address, { ignoreCase: true });
  await checkA11y(page, browserName);
  await press(page, 'Sign with my wallet');

  await expect(heading(page, 'Try it in test mode')).toBeVisible();
  await checkA11y(page, browserName);
  await press(page, 'I saved it');
  await press(page, 'Create 10.00 USDC test payment');
  await expect(heading(page, 'Payment')).toBeVisible();
  await expect(page.getByText('10.00 USDC').first()).toBeVisible();
});

test('an exception can be accepted as paid from the Needs attention view', async ({
  page,
  api,
  extension,
  browserName,
}) => {
  const asked = await paymentWith({ amount: '25000000' });
  const merchant = api.addMerchant({
    ...accountOf(extension.wallet),
    payments: [
      {
        ...asked,
        status: 'overpaid',
        exceptions: ['overpaid'],
        received: { confirmed: '30000000', pending: '0' },
        transfers: [transferOf(asked, '30000000')],
      },
    ],
  });
  await signIn(page, '/test/payments?exception=any');

  await expect(page.getByRole('link', { name: 'Needs attention' })).toHaveAttribute('aria-current', 'page');
  await checkA11y(page, browserName);
  await press(page, 'Accept as paid');

  await expect(page.getByText('You accepted it as paid.')).toBeVisible();
  await checkA11y(page, browserName);
  expect(merchant.payments[0]?.owner?.resolution).toBe('marked_paid');
});

test('a merchant moves to a new address, and the old one stays in the list', async ({
  page,
  api,
  extension,
  browserName,
}) => {
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page, '/test/settings/destinations');

  const base = page.getByRole('region', { name: 'Base Sepolia destination' });
  await base.getByRole('button', { name: 'Change this address', exact: true }).click();
  await page.getByLabel('New Base Sepolia address').fill(NEW_ADDRESS);
  await press(page, 'Change it with one signature');
  await expect(page.getByRole('dialog')).toContainText(NEW_ADDRESS);
  await press(page, 'Sign with my wallet');

  const oldAddresses = page.getByRole('table', { name: 'Replaced and retired addresses' });
  await expect(oldAddresses).toContainText(MY_ADDRESSES.eip155);
  await checkA11y(page, browserName);
});

test('the person who is invited opens the link and joins the team', async ({
  page,
  api,
  extension,
  browserName,
}) => {
  const staff = new EvmTestWallet(`0x${'22'.repeat(32)}`);
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await follow(page, 'Team');
  await page.getByLabel('Address of the wallet to invite').fill(staff.address);
  await press(page, 'Invite it with one signature');
  await press(page, 'Sign with my wallet');
  await expect(page.getByRole('button', { name: 'Copy the invite link' })).toBeVisible();
  await checkA11y(page, browserName);
  const inviteLink = await scanQrCode(page.getByRole('img', { name: 'Opens the invite' }));
  await press(page, 'Sign out');

  extension.wallet = staff;
  await signIn(page, inviteLink);
  await expect(heading(page, 'Join a team')).toBeVisible();
  await checkA11y(page, browserName);
  await press(page, 'Sign and join');

  await expect(page.getByText('(staff)')).toBeVisible();
  await checkA11y(page, browserName);
});

test('a new page starts at its top in a low window, and signing out ends the session', async ({
  page,
  api,
  extension,
}) => {
  await page.setViewportSize({ width: 640, height: 360 });
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await press(page, 'Open menu');
  await follow(page, 'Webhooks');
  await expect(heading(page, 'Webhooks')).toBeInViewport();

  await press(page, 'Open menu');
  await press(page, 'Sign out');

  await expect(page.getByRole('button', { name: 'Sign in with EVM wallet' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await expect.poll(() => api.callsTo('DELETE', '/v2/auth/session').length).toBe(1);
});
