// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { MY_ADDRESSES, REGISTRY } from '../../test/payments.ts';
import { click, confirm, fill, signShownText, valueOf } from '../../test/page.ts';

describe('OnboardingScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
    world.merchant.destinations = [];
    openApp(world.api, '/');
    await screen.findByText('Step 1 of 2: Set your destinations');
  });

  afterEach(closeBrowser);

  const isSaved = (): boolean => world.merchant.destinations.length > 0;

  it('fills in the address of the wallet that signed in, and advises another one', () => {
    expect(valueOf('EVM address').toLowerCase()).toBe(world.owner.address.toLowerCase());
    expect(valueOf('Solana address')).toBe('');
    expect(screen.getByText(/we recommend replacing the prefilled address/)).toBeDefined();
  });

  it('names the networks of an EVM address as the registry has them', async () => {
    const networks = REGISTRY.networks.map((network) =>
      network.name === 'Base' ? { ...network, name: 'Renamed' } : network,
    );
    openApp(world.api, '/', { ...REGISTRY, networks });

    expect(
      await screen.findByText(/An EVM address receives on Ethereum, BNB Smart Chain and Renamed\.$/),
    ).toBeDefined();
  });

  it('shows the whole text, and saves what was signed', async () => {
    fill('EVM address', MY_ADDRESSES.eip155);
    fill('Sui address', MY_ADDRESSES.sui);
    click('Confirm with one signature');

    const shown = await signShownText();

    await screen.findByText('Step 2 of 2: Try it in test mode');
    expect(shown).toContain(`Destination (eip155): ${MY_ADDRESSES.eip155}`);
    expect(shown).toContain(`Destination (sui): ${MY_ADDRESSES.sui}`);
    expect(world.owner.signed).toEqual([shown]);
    expect(world.merchant.destinations.map(({ family }) => family)).toEqual(['sui', 'eip155']);
  });

  it('hands over the first keys once, ready for the .env file', async () => {
    click('Confirm with one signature');
    await signShownText();

    const lines = (await screen.findByText(/^ZKPAY_API_KEY=/)).textContent.split('\n');

    expect(lines).toEqual([
      expect.stringMatching(/^ZKPAY_API_KEY=zk_test_/),
      '# Switch to live mode when you are ready:',
      expect.stringMatching(/^# ZKPAY_API_KEY=zk_live_/),
    ]);
  });

  it('creates no keys when nobody wants them', async () => {
    fireEvent.click(screen.getByRole('checkbox', { name: /starter API keys/ }));
    click('Confirm with one signature');
    await signShownText();

    await screen.findByText('Step 2 of 2: Try it in test mode');
    expect(world.merchant.apiKeys).toEqual([]);
    expect(screen.queryByText(/^ZKPAY_API_KEY=/)).toBeNull();
  });

  it('saves nothing when the owner closes the text', async () => {
    click('Confirm with one signature');
    await screen.findByRole('dialog', { name: 'Check what you sign' });

    confirm('Check what you sign', 'Cancel');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(world.owner.signed).toEqual([]);
    expect(isSaved()).toBe(false);
  });

  it('says that nothing changed when the wallet declines', async () => {
    world.owner.isDeclining = true;
    click('Confirm with one signature');
    await signShownText();

    expect(
      await screen.findByText('You declined it in your wallet. Nothing was changed.'),
    ).toBeDefined();
    expect(isSaved()).toBe(false);
  });

  it('opens no wallet when zkpay asks for a signature under other words', async () => {
    world.api.failNext('POST', '/v2/auth/actions', {
      status: 200,
      body: {
        nonce: 'b2'.repeat(48),
        text: 'zkpay: add your destinations',
        expires_at: '2026-12-20T10:05:00Z',
      },
    });

    click('Confirm with one signature');

    expect(await screen.findByText(/Nothing was signed/)).toBeDefined();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(world.owner.signed).toEqual([]);
  });

  it('explains an address that can not be used, before a wallet opens', async () => {
    fill('Solana address', MY_ADDRESSES.solana);
    world.api.failNext('POST', '/v2/auth/actions', {
      status: 422,
      body: {
        error: {
          code: 'destination_invalid',
          message: 'This wallet cannot be paid on Solana (destination_token_account).',
          param: 'params.destinations.1.destination',
          details: { reason: 'destination_token_account' },
        },
      },
    });

    click('Confirm with one signature');

    expect(await screen.findByText(/^This is a token account, not a wallet/)).toBeDefined();
    expect(world.owner.signed).toEqual([]);
  });

  it('refuses an address with a wrong letter without asking zkpay', async () => {
    fill('EVM address', MY_ADDRESSES.eip155.replace('3C', '3c'));

    click('Confirm with one signature');

    expect(await screen.findByText(/^A letter of this address is wrong/)).toBeDefined();
    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);
  });

  it('needs at least one address', async () => {
    fill('EVM address', ' ');

    click('Confirm with one signature');

    expect(await screen.findByText('Enter at least one address.')).toBeDefined();
  });
});
