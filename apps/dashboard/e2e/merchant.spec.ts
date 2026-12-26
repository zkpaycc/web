import { expectAccessible } from '@zkpay/ui/browser-checks';
import { transferOf } from '../test/payments.ts';
import { EvmTestWallet } from '../test/wallets.ts';
import { expect, test } from './fixtures.ts';

const NEW_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

test('a merchant opens an account, is paid, pays back, moves to a new address and adds staff', async ({
  page,
  api,
  extension,
}) => {
  const owner = extension.wallet;
  const staff = new EvmTestWallet(`0x${'22'.repeat(32)}`);
  const press = (name: string): Promise<void> =>
    page.getByRole('button', { name, exact: true }).click();
  const follow = (name: string): Promise<void> =>
    page.getByRole('link', { name, exact: true }).first().click();
  const heading = (name: string | RegExp) => page.getByRole('heading', { name });

  await test.step('signs in', async () => {
    await page.goto('/');
    await expectAccessible(page);
    await press('Sign in with EVM wallet');

    await expect(heading('Create merchant account')).toBeVisible();
  });

  await test.step('creates the account', async () => {
    await page.getByLabel('Business or display name').fill('Acme Goods');
    await expectAccessible(page);
    await press('Create merchant account');

    await expect(heading('Step 1 of 2: Set your destinations')).toBeVisible();
  });

  await test.step('confirms the first address with one signature', async () => {
    await expectAccessible(page);
    await press('Confirm with one signature');
    await expect(page.getByRole('dialog')).toContainText(owner.address, { ignoreCase: true });
    await expectAccessible(page);
    await press('Sign with my wallet');

    await expect(heading('Step 2 of 2: Try it in test mode')).toBeVisible();
    await expectAccessible(page);
    await press('I saved it');
  });

  await test.step('creates a payment', async () => {
    await follow('Pay yourself on testnet');
    await page.getByLabel('Amount in USDC').fill('25.00');
    await expectAccessible(page);
    await press('Create the link');

    await expect(heading('Share your payment link')).toBeVisible();
    await expectAccessible(page);
    await follow('See the payment');
    await expect(page.getByText('25.00 USDC').first()).toBeVisible();
  });

  await test.step('pays the excess back once, although the first try to save it fails', async () => {
    const [merchant] = api.merchants;
    const [asked] = merchant?.payments ?? [];
    if (merchant === undefined || asked === undefined) throw new Error('No payment was saved');
    merchant.payments = [
      {
        ...asked,
        status: 'paid',
        exceptions: ['overpaid'],
        received: { confirmed: '30000000', pending: '0' },
        transfers: [transferOf(asked, '30000000')],
      },
    ];
    api.failNext('POST', `/v2/payments/${asked.id}/resolution`, 'lost');
    await page.reload();
    await page.getByLabel('I checked this address with the customer').check();
    await expectAccessible(page);
    await press('Review the refund');
    await expectAccessible(page);
    await press('Send with Test Wallet');

    await expect(page.getByText(/has not saved it yet\. Nothing will be sent again/)).toBeVisible();
    await page.reload();
    await press('Save it again');
    await expect(page.getByText('You paid this customer back.')).toBeVisible();
    await expectAccessible(page);
    expect(owner.sent).toHaveLength(1);
    expect(merchant.payments[0]?.owner?.refund_tx_hash).toBe(`0x${'1'.padStart(64, '0')}`);
  });

  await test.step('moves to a new address', async () => {
    await follow('Destinations');
    await press('Change this address');
    await page.getByLabel('New EVM address').fill(NEW_ADDRESS);
    await press('Change it with one signature');
    await expect(page.getByRole('dialog')).toContainText(NEW_ADDRESS);
    await press('Sign with my wallet');

    await expect(page.getByRole('table', { name: 'Replaced and retired addresses' })).toContainText(
      owner.address,
      { ignoreCase: true },
    );
    await expectAccessible(page);
  });

  const inviteLink = await test.step('invites a second wallet', async () => {
    await follow('Team');
    await page.getByLabel('Address of the wallet to invite').fill(staff.address);
    await press('Invite it with one signature');
    await press('Sign with my wallet');
    await expect(page.getByRole('button', { name: 'Copy the invite link' })).toBeVisible();
    await expectAccessible(page);
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
    await press('Copy the invite link');
    const copied = (): Promise<string> => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(copied).toContain('/settings/team/accept?invite=');
    return copied();
  });

  await test.step('sees the top of a new page in a low window too', async () => {
    const window = page.viewportSize();
    await page.setViewportSize({ width: 640, height: 360 });
    await follow('Webhooks');

    await expect(heading('Webhooks')).toBeInViewport();
    if (window !== null) await page.setViewportSize(window);
  });

  await test.step('signs out, and nothing of the account stays', async () => {
    await press('Sign out');

    await expect(page.getByRole('button', { name: 'Sign in with EVM wallet' })).toBeVisible();
    expect(await page.evaluate(() => sessionStorage.length)).toBe(0);
    await expect
      .poll(() => api.callsTo('DELETE', '/v2/auth/session').length)
      .toBe(1);
  });

  await test.step('the invited person joins the team', async () => {
    extension.wallet = staff;
    await page.goto(inviteLink);
    await press('Sign in with EVM wallet');
    await expect(heading('Join a team')).toBeVisible();
    await expectAccessible(page);
    await press('Sign and join');

    await expect(page.getByText('(staff)')).toBeVisible();
    await expectAccessible(page);
  });
});
