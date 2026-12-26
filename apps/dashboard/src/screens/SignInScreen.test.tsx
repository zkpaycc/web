// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accountWith, closeBrowser, offerWallet, openApp, type World } from '../../test/open-app.tsx';
import { button, click, clickWhenReady } from '../../test/page.ts';
import { readSession } from '../session/session.ts';

describe('SignInScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await accountWith();
  });

  afterEach(closeBrowser);

  it('says that the wallet only signs in, before anybody signs', () => {
    openApp(world.api, '/');

    expect(screen.getByText(/This wallet is your operational wallet/)).toBeDefined();
    expect(screen.getByText(/zkpay never holds or controls your money/)).toBeDefined();
  });

  it('opens the only wallet, and keeps what it said about itself', async () => {
    offerWallet(world.owner);
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
    expect(world.owner.signed[0]).toContain('localhost:3000 wants you to sign in');
    expect(readSession()).toMatchObject({
      family: 'eip155',
      address: world.owner.address,
      chainId: 8453,
      walletKey: 'cc.zkpay.test',
    });
  });

  it('lets the merchant choose between two wallets', async () => {
    offerWallet(world.owner);
    offerWallet(world.owner, { name: 'Other Wallet', rdns: 'cc.zkpay.other' });
    openApp(world.api, '/');

    click('Sign in with EVM wallet');
    expect(world.owner.signed).toEqual([]);
    await clickWhenReady('Other Wallet');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
    expect(readSession()?.walletKey).toBe('cc.zkpay.other');
  });

  it.each([
    ['EVM', 'No EVM wallet found. Install MetaMask, Rabby or Coinbase Wallet.'],
    ['Solana', /^No Solana wallet found. Install /],
    ['Sui', /^No Sui wallet found. Install /],
  ])('says so when there is no %s wallet', async (family, message) => {
    openApp(world.api, '/');

    click(`Sign in with ${family} wallet`);

    expect(await screen.findByText(message)).toBeDefined();
    expect(button(`Sign in with ${family} wallet`).disabled).toBe(false);
  });

  it('says what happened when the wallet declines', async () => {
    offerWallet(world.owner);
    world.owner.isDeclining = true;
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    expect(
      await screen.findByText('You declined it in your wallet. Try again when you are ready.'),
    ).toBeDefined();
  });

  it('says only that it failed when zkpay refuses the signature', async () => {
    offerWallet(world.owner);
    world.api.failNext('POST', '/v2/auth/session', {
      status: 401,
      body: { error: { code: 'siwe_invalid', message: 'Domain mismatch' } },
    });
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    expect(await screen.findByText('Sign-in failed. Try again.')).toBeDefined();
  });

  it('moves a wallet on an unknown network to Base, and signs a new text', async () => {
    offerWallet(world.owner);
    world.owner.chainId = 1337;
    world.api.failNext('POST', '/v2/auth/session', {
      status: 401,
      body: { error: { code: 'siwe_chain_unsupported', message: 'Chain 1337 is not enabled.' } },
    });
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    await screen.findByRole('heading', { name: 'Home' });
    const nonces = world.owner.signed.map((text) => /^Nonce: (.*)$/m.exec(text)?.[1]);
    expect(world.owner.chainId).toBe(8453);
    expect(new Set(nonces).size).toBe(2);
  });

  it('tells an invited person which wallet to use', () => {
    openApp(world.api, '/settings/team/accept?invite=1');

    expect(
      screen.getByText('You were invited to a team. Sign in with the wallet that was invited.'),
    ).toBeDefined();
  });
});
