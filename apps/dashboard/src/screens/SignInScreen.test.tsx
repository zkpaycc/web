// @vitest-environment jsdom
import { act, screen } from '@testing-library/react';
import { NETWORKS } from '@zkpay/registry';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { accountWith, closeBrowser, offerWallet, openApp, type World } from '../../test/open-app.tsx';
import { button, click, clickWhenReady } from '../../test/page.ts';
import { registryWithOpen } from '../../test/registries.ts';
import { suiTestWallet } from '../../test/wallets.ts';
import { readSession } from '../session/session.ts';

describe('SignInScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await accountWith();
  });

  afterEach(closeBrowser);

  it('says that the wallet only signs in, before anybody signs', () => {
    openApp(world.api, '/');

    expect(screen.getByText(/You use this wallet to sign in/)).toBeDefined();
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
      chainId: 84532,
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
      body: { error: { code: 'signin_invalid', message: 'Domain mismatch' } },
    });
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    expect(await screen.findByText('Sign-in failed. Try again.')).toBeDefined();
  });

  it('asks a wallet on a network that is not open for one signature, on one that is', async () => {
    offerWallet(world.owner);
    world.owner.chainId = 1;
    openApp(world.api, '/', registryWithOpen(NETWORKS.BASE_SEPOLIA));

    click('Sign in with EVM wallet');

    await screen.findByRole('heading', { name: 'Home' });
    expect(world.owner.chainId).toBe(84532);
    expect(world.owner.signed).toHaveLength(1);
  });

  it('passes on which networks are open when zkpay refuses this one', async () => {
    const message = 'Chain 84532 is not open for sign-in. Open networks: Ethereum Sepolia.';
    offerWallet(world.owner);
    world.api.failNext('POST', '/v2/auth/session', {
      status: 401,
      body: { error: { code: 'signin_chain_unsupported', message } },
    });
    openApp(world.api, '/');

    click('Sign in with EVM wallet');

    expect(await screen.findByText(message)).toBeDefined();
  });

  it('tells an invited person which wallet to use', () => {
    openApp(world.api, '/settings/team/accept?invite=1');

    expect(
      screen.getByText('You were invited to a team. Sign in with the wallet that was invited.'),
    ).toBeDefined();
  });

  it('skips Sui wallets that cannot sign personal messages and accepts late-registering Sui wallets', async () => {
    const payOnlySui = {
      name: 'PayOnlySui',
      chains: ['sui:mainnet'],
      accounts: [],
      features: {
        'standard:connect': { connect: () => Promise.resolve({ accounts: [] }) },
        'sui:signAndExecuteTransaction': {
          signAndExecuteTransaction: () => Promise.resolve({ digest: 'unused' }),
        },
      },
    };
    openApp(world.api, '/');

    let unregister: () => void = () => undefined;
    act(() => {
      window.dispatchEvent(
        new CustomEvent('wallet-standard:register-wallet', {
          detail: ({ register }: { readonly register: (...w: unknown[]) => () => void }) => {
            unregister = register(payOnlySui);
          },
        }),
      );
    });

    click('Sign in with Sui wallet');
    expect(await screen.findByText(/^No Sui wallet found. Install /)).toBeDefined();
    unregister();

    const validSui = suiTestWallet(new Uint8Array(32).fill(7));
    act(() => {
      window.dispatchEvent(
        new CustomEvent('wallet-standard:register-wallet', {
          detail: ({ register }: { readonly register: (...w: unknown[]) => () => void }) => {
            unregister = register(validSui);
          },
        }),
      );
    });

    click('Sign in with Sui wallet');
    expect(
      await screen.findByText('zkpay sent a sign-in text that is not right. Nothing was signed.'),
    ).toBeDefined();
    expect(screen.queryByText(/^No Sui wallet found/)).toBeNull();
    unregister();
  });
});
