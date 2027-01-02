// @vitest-environment jsdom
import { act, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeApi, type Answer } from '../test/fake-api.ts';
import {
  accountWith,
  closeBrowser,
  keepSession,
  offerWallet,
  openApp,
  signedInOwner,
  signedInStaff,
  startSession,
  type World,
} from '../test/open-app.tsx';
import {
  click,
  clickWhenReady,
  confirm,
  fill,
  follow,
  heading,
  signShownText,
} from '../test/page.ts';
import { EvmTestWallet } from '../test/wallets.ts';
import { readSession } from './session/session.ts';

const EXPIRED = 'Your session has ended. Sign in again to go on.';
const WALLET_LEFT =
  'Your wallet left the account you signed in with. Sign in again to go on.';

afterEach(closeBrowser);

function refusal(status: number, code: string): Answer {
  return { status, body: { error: { code, message: `Refused with ${code}.` } } };
}

describe('a session', () => {
  it.each([
    ['a 503', '/v2/merchants/me', { status: 503 }],
    ['a 429', '/v2/merchants/me', { status: 429 }],
    ['another 403', '/v2/merchants/me', refusal(403, 'forbidden')],
    ['no answer at all', '/v2/merchants/me', 'lost'],
    ['a 503 for the addresses', '/v2/destinations', { status: 503 }],
  ] as const)('survives %s when the page is loaded again', async (_, path, answer) => {
    const { api } = await signedInOwner();
    const session = readSession();
    api.failNext('GET', path, answer);
    openApp(api, '/payments');

    await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByText(/Step 1 of 2|Create merchant account/)).toBeNull();
    expect(readSession()).toEqual(session);
    click('Try again');

    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeDefined();
    expect(window.location.pathname).toBe('/payments');
  });

  it('ends when zkpay refuses it while the page is loaded again', async () => {
    const { api } = await signedInOwner();
    api.endSessions();

    openApp(api, '/payments');

    expect(await screen.findByText(EXPIRED)).toBeDefined();
    expect(readSession()).toBeUndefined();
  });

  it('leads to a new account when zkpay says that the wallet has none', async () => {
    const { api } = await signedInOwner();
    api.failNext('GET', '/v2/merchants/me', refusal(403, 'no_merchant'));

    openApp(api, '/payments');

    expect(await screen.findByRole('heading', { name: 'Create merchant account' })).toBeDefined();
  });

  it('opens the first setup for an owner without any address', async () => {
    const { api, merchant } = await signedInOwner();
    merchant.destinations = [];

    openApp(api, '/payments');

    expect(await screen.findByText('Set your test destinations')).toBeDefined();
  });

  it('opens the account for staff before the owner has set an address', async () => {
    const { api, merchant } = await signedInStaff();
    merchant.destinations = [];
    openApp(api, '/payments');

    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeDefined();
  });

  it('opens the account of an owner who retired the last address', async () => {
    const { api, merchant } = await signedInOwner();
    merchant.destinations = merchant.destinations.map((row) => ({ ...row, status: 'retired' }));

    openApp(api, '/');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
  });

  it('asks to sign in again when it has ended, and goes on at the same page', async () => {
    const { api } = await signedInOwner();
    openApp(api, '/test/settings/team');
    await screen.findByRole('heading', { name: 'Team' });
    api.endSessions();

    follow('Payment settings');
    await screen.findByText(EXPIRED);
    expect(readSession()).toBeUndefined();
    click('Sign in with EVM wallet');

    expect(await screen.findByRole('heading', { name: 'Payment settings' })).toBeDefined();
    expect(window.location.pathname).toBe('/test/settings/payments');
  });

  it('is not ended by a late answer to the one before', async () => {
    const { api } = await signedInOwner();
    openApp(api, '/settings/payments');
    await screen.findByRole('button', { name: 'Save allowance' });
    let refuse: (answer: Answer) => void = () => undefined;
    const lateAnswer = new Promise<Answer>((resolve) => {
      refuse = resolve;
    });
    api.replyNext('PATCH', '/v2/merchants/me/settings', () => lateAnswer);
    click('Save allowance');
    api.endSessions();
    follow('Team');
    await screen.findByText(EXPIRED);
    click('Sign in with EVM wallet');
    await screen.findByRole('heading', { name: 'Team' });

    await act(async () => {
      refuse(refusal(401, 'unauthorized'));
      await lateAnswer;
    });

    expect(heading()).toBe('Team');
    expect(readSession()).toBeDefined();
  });

  it('ends at once on sign-out, also when zkpay does not answer', async () => {
    const { api } = await signedInOwner();
    openApp(api, '/payments');
    await screen.findByRole('heading', { name: 'Payments' });
    api.replyNext('DELETE', '/v2/auth/session', () => new Promise(() => undefined));

    click('Sign out');

    expect(heading()).toBe('Sign in to the zkpay dashboard');
    expect(readSession()).toBeUndefined();
    expect(window.location.pathname).toBe('/signin');
    await waitFor(() => {
      expect(api.callsTo('DELETE', '/v2/auth/session')).toHaveLength(1);
    });
  });

  it('ends when the wallet moves to another account', async () => {
    const { api, owner } = await signedInOwner();
    openApp(api, '/');
    await screen.findByRole('heading', { name: 'Home' });

    act(() => {
      owner.emit('accountsChanged', ['0x90F79bf6EB2c4f870365E785982E1f101E93b906']);
    });

    expect(screen.getByText(WALLET_LEFT)).toBeDefined();
    expect(readSession()).toBeUndefined();
    await waitFor(() => {
      expect(api.callsTo('DELETE', '/v2/auth/session')).toHaveLength(1);
    });
  });

  it('notices the wallet too when it shows up after the page was loaded', async () => {
    const { api, owner } = await accountWith();
    keepSession(api, owner);
    openApp(api, '/');
    await screen.findByRole('heading', { name: 'Home' });

    offerWallet(owner);
    act(() => {
      window.dispatchEvent(new Event('eip6963:requestProvider'));
    });
    act(() => {
      owner.emit('accountsChanged', []);
    });

    expect(heading()).toBe('Sign in to the zkpay dashboard');
  });

  it('shows the next account nothing of the last one', async () => {
    const { api, merchant } = await signedInOwner();
    merchant.changes = [
      {
        id: 'change-1',
        action: 'add',
        family: 'eip155',
        network: 'eip155:1',
        livemode: true,
        old: null,
        new: 'eip155:1:0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
        signed_by: `eip155:1:${merchant.owner.address}`,
        applied_at: new Date().toISOString(),
      },
    ];
    openApp(api, '/');
    await screen.findByText(/was added/);
    const other = new EvmTestWallet(`0x${'44'.repeat(32)}`);
    api.addMerchant({
      owner: { family: 'eip155', address: other.address },
      displayName: 'Second shop',
      destinations: merchant.destinations,
    });

    click('Sign out');
    offerWallet(other, { name: 'Second Wallet', rdns: 'cc.zkpay.second' });
    click('Sign in with EVM wallet');
    await clickWhenReady('Second Wallet');

    expect(await screen.findByText('Second shop')).toBeDefined();
    expect(screen.queryByText(/was added/)).toBeNull();
    expect(screen.queryByText('Acme Goods')).toBeNull();
  });
});

describe('new API keys', () => {
  let world: World;

  async function createKey(): Promise<string> {
    world = await signedInOwner();
    openApp(world.api, '/test/developers/keys');
    await screen.findByLabelText('Name');
    click('Create a test key with one signature');
    await signShownText();
    return (await screen.findByText(/^ZKPAY_API_KEY=/)).textContent;
  }

  it('stay on screen on every page until the merchant has saved them', async () => {
    const line = await createKey();

    follow('Payments');
    await screen.findByRole('heading', { name: 'Payments' });
    expect(screen.getByText(line)).toBeDefined();
    click('I saved it');

    expect(screen.queryByText(line)).toBeNull();
  });

  it('are not replaced by the next ones', async () => {
    const line = await createKey();

    fill('Name', 'Second server');
    click('Create a test key with one signature');
    await signShownText();

    await waitFor(() => {
      expect(screen.getAllByText(/^ZKPAY_API_KEY=/)).toHaveLength(2);
    });
    expect(screen.getByText(line)).toBeDefined();
  });

  it('are still there when the session ends', async () => {
    const line = await createKey();
    world.api.endSessions();

    follow('Team');
    await screen.findByText(EXPIRED);

    expect(screen.getByText(line)).toBeDefined();
  });

  it('are still there when the wallet moves to another account', async () => {
    const line = await createKey();

    act(() => {
      world.owner.emit('accountsChanged', []);
    });

    expect(screen.getByText(WALLET_LEFT)).toBeDefined();
    expect(screen.getByText(line)).toBeDefined();
  });

  it('are not shown to another account that signs in next', async () => {
    const line = await createKey();
    const other = new EvmTestWallet(`0x${'44'.repeat(32)}`);
    world.api.addMerchant({
      owner: { family: 'eip155', address: other.address },
      destinations: world.merchant.destinations,
    });
    act(() => {
      world.owner.emit('accountsChanged', []);
    });

    offerWallet(other, { name: 'Second Wallet', rdns: 'cc.zkpay.second' });
    click('Sign in with EVM wallet');
    await clickWhenReady('Second Wallet');

    await screen.findByRole('navigation', { name: 'Dashboard' });
    expect(screen.queryByText(line)).toBeNull();
  });

  it('are not lost by a sign-out without a question', async () => {
    const line = await createKey();

    click('Sign out');
    expect(screen.getByText(line)).toBeDefined();
    confirm('Sign out without your new API keys?', 'Sign out');

    expect(heading()).toBe('Sign in to the zkpay dashboard');
    expect(screen.queryByText(line)).toBeNull();
  });
});

describe('pages', () => {
  async function openAt(path: string): Promise<World> {
    const world = await signedInOwner();
    openApp(world.api, path);
    await screen.findByRole('navigation', { name: 'Dashboard' });
    return world;
  }

  it('change without a page load, and go back with the browser', async () => {
    await openAt('/test');

    follow('Payments');
    await screen.findByRole('heading', { name: 'Payments' });
    expect(window.location.pathname).toBe('/test/payments');
    window.history.back();

    expect(await screen.findByRole('heading', { name: 'Home, test mode' })).toBeDefined();
  });

  it.each([
    ['before anyone signs in', accountWith, 'Sign in to the zkpay dashboard'],
    ['after sign-in', signedInOwner, 'Home'],
  ] as const)('link to the terms, privacy and support %s', async (_, start, title) => {
    const { api } = await start();
    openApp(api, '/');
    await screen.findByRole('heading', { name: title });

    const links = within(screen.getByRole('contentinfo')).getAllByRole('link');

    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      'https://zkpay.cc/terms',
      'https://zkpay.cc/privacy',
      'https://zkpay.cc/support',
    ]);
  });

  it('move the focus to the new page', async () => {
    await openAt('/test');

    follow('Payments');

    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('main'));
    });
  });

  it.each(['/nowhere', '/payments/%', '/payments/a/b'])('say so when %s leads nowhere', async (path) => {
    await openAt(path);

    expect(heading()).toBe('There is no such page');
  });

  it('keep the menu when one of them breaks', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { api } = await signedInOwner();
    api.failNext('GET', '/v2/webhook-endpoints', { status: 200, body: {} });
    openApp(api, '/webhooks');

    await screen.findByText('This page stopped working');
    follow('Payments');

    expect(await screen.findByRole('heading', { name: 'Payments' })).toBeDefined();
  });

  it('go home from the sign-in address once somebody is signed in', async () => {
    await openAt('/signin');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
    expect(window.location.pathname).toBe('/');
  });

  it('switch between test and live mode', async () => {
    await openAt('/test/payments');
    expect(screen.getByRole('banner').textContent).toMatch(/^Test mode: testnet data only/);

    follow('Switch to live');

    expect(await screen.findByRole('heading', { name: 'Home' })).toBeDefined();
    expect(screen.queryByRole('banner')).toBeNull();
  });
});

describe('a wallet without an account', () => {
  it('creates one, and goes on to the first setup', async () => {
    const api = new FakeApi(window.location.origin);
    startSession(api, new EvmTestWallet(`0x${'55'.repeat(32)}`));
    openApp(api, '/');
    await screen.findByRole('heading', { name: 'Create merchant account' });

    fill('Business or display name', ' Acme Goods ');
    click('Create merchant account');

    await screen.findByText('Set your test destinations');
    expect(api.callsTo('POST', '/v2/merchants')).toMatchObject([
      { body: { display_name: 'Acme Goods' } },
    ]);
  });
});
