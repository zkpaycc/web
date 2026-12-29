// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copiedTexts } from '../../test/clipboard.ts';
import {
  closeBrowser,
  openApp,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { MY_ADDRESSES } from '../../test/payments.ts';
import { click, confirm, fill, rowsOf, signShownText } from '../../test/page.ts';

const TABLE = 'Wallets in this account';
const STAFF_ADDRESS = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('TeamScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
    world.merchant.staff = [
      {
        id: 'wallet-1',
        family: 'eip155',
        address: STAFF_ADDRESS,
        role: 'staff',
        verified_chain: null,
        added_at: '2026-12-10T10:00:00Z',
      },
    ];
    openApp(world.api, '/settings/team');
    await screen.findByRole('table', { name: TABLE });
  });

  afterEach(closeBrowser);

  async function invite(): Promise<string> {
    fill('Kind of wallet', 'sui');
    fill('Address of the wallet to invite', MY_ADDRESSES.sui);
    click('Invite it with one signature');
    return signShownText();
  }

  it('says that nobody can bring back a lost owner wallet', () => {
    expect(screen.getByText(/^Nobody can restore a lost owner wallet/)).toBeDefined();
  });

  it('invites a wallet of the chosen kind, and names it in the text', async () => {
    const text = await invite();

    expect(await screen.findByRole('button', { name: 'Copy the invite link' })).toBeDefined();
    expect(text).toContain(`Wallet: ${MY_ADDRESSES.sui} (sui)\nRole: staff`);
  });

  it('gives a link to the page that accepts the invite', async () => {
    const copied = copiedTexts();
    await invite();
    await screen.findByRole('button', { name: 'Copy the invite link' });

    click('Copy the invite link');

    await waitFor(() => {
      expect(copied).toEqual([
        expect.stringMatching(
          /^http:\/\/localhost:3000\/settings\/team\/accept\?invite=invite-\d+$/,
        ),
      ]);
    });
  });

  it('removes a wallet after a question and a signature', async () => {
    click('Remove');
    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);

    confirm('Remove this wallet from your team?', 'Remove it');
    const text = await signShownText();

    await waitFor(() => {
      expect(world.merchant.staff).toEqual([]);
    });
    expect(text).toContain(`Wallet: ${STAFF_ADDRESS} (eip155)\nRole: staff\nWallet id: wallet-1`);
    expect(await screen.findByText('No wallets.')).toBeDefined();
  });

  it('keeps the wallet when the owner signs nothing', async () => {
    click('Remove');
    confirm('Remove this wallet from your team?', 'Remove it');
    await screen.findByRole('dialog', { name: 'Check what you sign' });

    confirm('Check what you sign', 'Cancel');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(rowsOf(TABLE)).toHaveLength(1);
  });
});

describe('TeamScreen for staff', () => {
  afterEach(closeBrowser);

  it('shows the wallets, with nothing to invite or remove', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/settings/team');

    await screen.findByRole('table', { name: TABLE });
    expect(rowsOf(TABLE)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Invite|Remove/ })).toBeNull();
  });
});
