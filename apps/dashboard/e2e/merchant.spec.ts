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

const accountOf = ({ address }: EvmTestWallet) => ({
  owner: { family: 'eip155', address },
  destinations: [destinationRow()],
});

test('a new merchant confirms an address with one signature and shares a payment link', async ({
  page,
  extension,
}) => {
  await page.goto('/');
  await expectAccessible(page);
  await press(page, 'Sign in with EVM wallet');

  await expect(heading(page, 'Create merchant account')).toBeVisible();
  await page.getByLabel('Business or display name').fill('Acme Goods');
  await expectAccessible(page);
  await press(page, 'Create merchant account');

  await expect(heading(page, 'Step 1 of 2: Set your destinations')).toBeVisible();
  await expectAccessible(page);
  await press(page, 'Confirm with one signature');
  await expect(page.getByRole('dialog')).toContainText(extension.wallet.address, { ignoreCase: true });
  await expectAccessible(page);
  await press(page, 'Sign with my wallet');

  await expect(heading(page, 'Step 2 of 2: Try it in test mode')).toBeVisible();
  await expectAccessible(page);
  await press(page, 'I saved it');
  await follow(page, 'Pay yourself on testnet');
  await page.getByLabel('Amount in USDC').fill('25.00');
  await expectAccessible(page);
  await press(page, 'Create the link');

  await expect(heading(page, 'Share your payment link')).toBeVisible();
  await expectAccessible(page);
  await follow(page, 'See the payment');
  await expect(page.getByText('25.00 USDC').first()).toBeVisible();
});

test('an excess is paid back once, although the first try to save it fails', async ({
  page,
  api,
  extension,
}) => {
  const asked = await paymentWith({ amount: '25000000' });
  const merchant = api.addMerchant({
    ...accountOf(extension.wallet),
    payments: [
      {
        ...asked,
        status: 'paid',
        exceptions: ['overpaid'],
        received: { confirmed: '30000000', pending: '0' },
        transfers: [transferOf(asked, '30000000')],
      },
    ],
  });
  api.failNext('POST', `/v2/payments/${asked.id}/resolution`, 'lost');
  await signIn(page, `/test/payments/${asked.id}`);

  await press(page, 'Refund this payment');
  await page.getByRole('checkbox', { name: 'I checked this address with the customer' }).click();
  await expectAccessible(page);
  await press(page, 'Review the refund');
  await expectAccessible(page);
  await press(page, 'Send with Test Wallet');
  await expect(page.getByText(/has not saved it yet\. Nothing will be sent again/)).toBeVisible();
  await page.reload();
  await press(page, 'Save it again');

  await expect(page.getByText('You paid this customer back.')).toBeVisible();
  await expectAccessible(page);
  expect(extension.wallet.sent).toHaveLength(1);
  expect(merchant.payments[0]?.owner?.refund_tx_hash).toBe(`0x${'1'.padStart(64, '0')}`);
});

test('a merchant moves to a new address, and the old one stays in the list', async ({
  page,
  api,
  extension,
}) => {
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await follow(page, 'Destinations');
  await press(page, 'Change this address');
  await page.getByLabel('New EVM address').fill(NEW_ADDRESS);
  await press(page, 'Change it with one signature');
  await expect(page.getByRole('dialog')).toContainText(NEW_ADDRESS);
  await press(page, 'Sign with my wallet');

  const oldAddresses = page.getByRole('table', { name: 'Replaced and retired addresses' });
  await expect(oldAddresses).toContainText(MY_ADDRESSES.eip155);
  await expectAccessible(page);
});

test('the person who is invited opens the link and joins the team', async ({
  page,
  api,
  extension,
}) => {
  const staff = new EvmTestWallet(`0x${'22'.repeat(32)}`);
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await follow(page, 'Team');
  await page.getByLabel('Address of the wallet to invite').fill(staff.address);
  await press(page, 'Invite it with one signature');
  await press(page, 'Sign with my wallet');
  await expect(page.getByRole('button', { name: 'Copy the invite link' })).toBeVisible();
  await expectAccessible(page);
  const inviteLink = await scanQrCode(page.getByRole('img', { name: 'Opens the invite' }));
  await press(page, 'Sign out');

  extension.wallet = staff;
  await signIn(page, inviteLink);
  await expect(heading(page, 'Join a team')).toBeVisible();
  await expectAccessible(page);
  await press(page, 'Sign and join');

  await expect(page.getByText('(staff)')).toBeVisible();
  await expectAccessible(page);
});

test('signing out ends the session and leaves nothing of the account in the browser', async ({
  page,
  api,
  extension,
}) => {
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await press(page, 'Sign out');

  await expect(page.getByRole('button', { name: 'Sign in with EVM wallet' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
  await expect.poll(() => api.callsTo('DELETE', '/v2/auth/session').length).toBe(1);
});

test('a new page starts at its top, in a low window too', async ({ page, api, extension }) => {
  await page.setViewportSize({ width: 640, height: 360 });
  api.addMerchant(accountOf(extension.wallet));
  await signIn(page);

  await press(page, 'Open menu');
  await follow(page, 'Webhooks');

  await expect(heading(page, 'Webhooks')).toBeInViewport();
});
