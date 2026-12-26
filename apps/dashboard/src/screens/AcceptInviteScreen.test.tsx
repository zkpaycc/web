// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  accountWith,
  closeBrowser,
  openApp,
  signedInStaff,
  startSession,
  type World,
} from '../../test/open-app.tsx';
import { click, follow } from '../../test/page.ts';
import { EvmTestWallet } from '../../test/wallets.ts';

describe('AcceptInviteScreen', () => {
  let world: World;
  let invited: EvmTestWallet;

  beforeEach(async () => {
    world = await accountWith();
    invited = new EvmTestWallet(`0x${'66'.repeat(32)}`);
    startSession(world.api, invited);
  });

  afterEach(closeBrowser);

  function invite(): { id: string; text: string } {
    return world.api.addInvite(world.merchant, { family: 'eip155', address: invited.address });
  }

  function open(id: string): void {
    openApp(world.api, `/settings/team/accept?invite=${id}`);
  }

  it('shows who invites and what is signed, and joins', async () => {
    const { id, text } = invite();
    open(id);

    await screen.findByText(/^Acme Goods invites this wallet/);
    expect(document.querySelector('pre')?.textContent).toBe(text);
    click('Sign and join');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
    expect(screen.getByText(/\(staff\)/)).toBeDefined();
    expect(invited.signed).toEqual([text]);
    expect(world.merchant.staff).toMatchObject([{ address: invited.address, role: 'staff' }]);
  });

  it.each([
    ['another role', 'Role: staff', 'Role: owner'],
    ['another wallet', 'Wallet: 0x', 'Wallet: 0y'],
    ['another page', 'Origin: http://localhost:3000', 'Origin: https://elsewhere.example'],
    ['no sender', /Invited by: .*/, 'Invited by: a friend'],
  ])('signs nothing when the text names %s', async (_, from, to) => {
    const { id, text } = invite();
    world.api.failNext('GET', `/v2/wallet-invites/${id}`, {
      status: 200,
      body: {
        id,
        merchant: { id: world.merchant.id, display_name: 'Acme Goods' },
        role: 'staff',
        text: text.replace(from, to),
        expires_at: '2026-12-21T10:00:00Z',
      },
    });

    open(id);

    expect(await screen.findByText(/^(The text of this|This) invite (is not right|does not say)/)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sign and join' })).toBeNull();
  });

  it('says so when the invite is not for this wallet, or is used up', async () => {
    open('invite-unknown');

    expect(await screen.findByText('There is no open invite for this wallet.')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Sign and join' })).toBeNull();
  });

  it('keeps the invite when the wallet declines', async () => {
    const { id } = invite();
    invited.isDeclining = true;
    open(id);
    await screen.findByText(/^Acme Goods invites this wallet/);

    click('Sign and join');

    expect(
      await screen.findByText('You declined it in your wallet. Nothing was changed.'),
    ).toBeDefined();
    expect(world.merchant.staff).toEqual([]);
  });
});

describe('an invite opened by somebody who already has an account', () => {
  afterEach(closeBrowser);

  it('says why the wallet can not accept it', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/settings/team/accept?invite=1');

    expect(await screen.findByText("This wallet can't accept the invite")).toBeDefined();
    follow('Home');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
  });
});
