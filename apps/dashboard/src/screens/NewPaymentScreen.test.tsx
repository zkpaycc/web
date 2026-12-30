// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { digestHex, decodeId } from '@zkpay/core';
import { NETWORKS } from '@zkpay/registry';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { copiedTexts } from '../../test/clipboard.ts';
import {
  closeBrowser,
  openApp,
  PAY_HOST,
  signedDestination,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { API_URL } from '../../test/fake-api.ts';
import { MY_ADDRESSES, ownerBlock, paymentFromId, paymentWith } from '../../test/payments.ts';
import { EvmTestWallet } from '../../test/wallets.ts';
import { button, click, clickWhenReady, fill, valueOf } from '../../test/page.ts';
import { registryWithOpen } from '../../test/registries.ts';
import type { Payment } from '../api/types.ts';

const FOREIGN_ADDRESS = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('NewPaymentScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
  });

  afterEach(closeBrowser);

  async function open(path = '/test/payments/new'): Promise<void> {
    openApp(world.api, path);
    await screen.findByRole('button', { name: 'Create payment' });
  }

  const registrations = () => world.api.callsTo('POST', '/v2/payments');
  const sentIds = () => registrations().map(({ body }) => body['id']);
  const isShared = (): Promise<HTMLElement> => screen.findByText('Share your payment link');

  function saveAs(changed: Partial<Payment>): void {
    world.api.replyNext('POST', '/v2/payments', ({ body }) => ({
      status: 201,
      body: {
        ...paymentFromId(String(body['id'])),
        deposit_address: String(body['deposit_address']),
        ...changed,
      },
    }));
  }

  function answerAsNode(results: Readonly<Record<string, string>>): void {
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      if (url.startsWith(API_URL)) return world.api.fetch(url, init);
      const { id, method } = JSON.parse(init.body as string) as { id: number; method: string };
      return Promise.resolve(Response.json({ jsonrpc: '2.0', id, result: results[method] }));
    });
  }

  function expectNothingShared(): void {
    expect(screen.queryByText('Share your payment link')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy checkout link' })).toBeNull();
  }

  it('suggests USDC on Base to the active address, without mentioning a fee', async () => {
    await open();

    expect(valueOf('Network')).toBe('eip155:84532');
    expect(valueOf('Token')).toBe('USDC');
    expect(valueOf('Amount in USDC')).toBe('10.00');
    expect(screen.getByText('The money goes to')).toBeDefined();
    expect(screen.queryByText(/0\.5%/)).toBeNull();
    expect(screen.queryByRole('radio', { name: /^Reusable/ })).toBeNull();
    expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
      MY_ADDRESSES.eip155,
    );
  });

  it('makes the payment here, saves it with the order reference, and shares what the id says', async () => {
    await open();
    fill('Amount in USDC', '25.5');
    fill('Order or invoice reference (optional)', 'ORD-7');
    click('Create payment');
    await isShared();

    const [sent] = registrations();
    const decoded = decodeId(String(sent?.body['id']));
    const saved = world.merchant.payments[0];
    expect(decoded.terms.amount).toBe(25_500_000n);
    expect(sent?.headers).toMatchObject({ 'idempotency-key': digestHex(decoded.payload) });
    expect(sent?.body).toEqual({
      id: saved?.id,
      deposit_address: saved?.deposit_address,
      kind: 'single',
      reference_id: 'ORD-7',
    });
    expect(screen.getByText('It takes 25.50 USDC on Base Sepolia.')).toBeDefined();
    expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
      saved?.deposit_address,
    );
  });

  it('copies the link that opens the payment for the customer', async () => {
    const copied = copiedTexts();
    await open();
    click('Create payment');
    await isShared();

    click('Copy checkout link');

    await waitFor(() => {
      expect(copied).toEqual([`https://${PAY_HOST}/p/${String(sentIds()[0])}`]);
    });
  });

  it('requires an amount for one-time payments', async () => {
    await open();
    fill('Amount in USDC', '');
    click('Create payment');

    expect(await screen.findByText('Enter an amount for a one-time payment.')).toBeDefined();
    expect(registrations()).toEqual([]);
  });

  it.each([
    ['ten', 'Enter the amount as plain digits, for example 10.00.'],
    ['0', 'Enter an amount greater than zero.'],
    ['1.0000001', 'This asset has at most 6 decimals.'],
  ])('refuses the amount %s', async (typed, message) => {
    await open();
    fill('Amount in USDC', typed);
    click('Create payment');

    expect(await screen.findByText(message)).toBeDefined();
    expect(registrations()).toEqual([]);
  });

  it('sends the same payment again when no answer came', async () => {
    await open();
    world.api.failNext('POST', '/v2/payments', 'lost');
    click('Create payment');

    await clickWhenReady('Try again');

    await isShared();
    expect(sentIds()).toHaveLength(2);
    expect(new Set(sentIds()).size).toBe(1);
  });

  it('makes another payment when a field was changed after a failure', async () => {
    await open();
    world.api.failNext('POST', '/v2/payments', 'lost');
    click('Create payment');
    await screen.findByRole('button', { name: 'Try again' });

    fill('Amount in USDC', '11');
    click('Try again');

    await isShared();
    expect(new Set(sentIds()).size).toBe(2);
  });

  it.each([
    ['destination', { destination: `eip155:84532:${FOREIGN_ADDRESS}` }],
    ['deposit_address', { deposit_address: FOREIGN_ADDRESS }],
    ['amount', { amount: '1' }],
  ])('shares nothing, and offers no retry, when zkpay saved another %s', async (field, changed) => {
    await open();
    saveAs(changed);

    click('Create payment');

    expect(
      await screen.findByText(new RegExp(`^This link can't be shared. The ${field} should be`)),
    ).toBeDefined();
    expectNothingShared();
    expect(screen.queryByRole('button', { name: /Try again|Create payment/ })).toBeNull();
  });

  describe('per customer channel', () => {
    async function createFor(customer: string): Promise<void> {
      await open();
      fireEvent.click(screen.getByRole('radio', { name: /^Payment channel/ }));
      fill('Customer reference (optional)', customer);
      click('Create payment channel');
    }

    it('saves a channel without a reference when the field is blank', async () => {
      await createFor('');

      await isShared();
      expect(registrations()[0]?.body).toMatchObject({
        kind: 'per_customer',
      });
      expect(registrations()[0]?.body).not.toHaveProperty('reference_id');
      expect(screen.getByText('It takes any amount of USDC on Base Sepolia.')).toBeDefined();
    });

    it('saves the reference with a payment of any amount', async () => {
      await createFor(' anna ');

      await isShared();
      expect(registrations()[0]?.body).toMatchObject({
        kind: 'per_customer',
        reference_id: 'customer:anna',
        reuse_channel: true,
      });
      expect(registrations()[0]?.body).not.toHaveProperty('id');
    });

    it('shares the payment that this customer already has', async () => {
      const known = {
        ...(await paymentWith()),
        kind: 'per_customer',
        owner: ownerBlock({ reference_id: 'customer:anna' }),
      };
      world.merchant.payments = [known];

      await createFor('anna');

      await isShared();
      expect(registrations()[0]?.body).toMatchObject({
        network: known.network,
        asset: known.asset,
        kind: 'per_customer',
        reference_id: 'customer:anna',
        reuse_channel: true,
      });
      expect(registrations()[0]?.body).not.toHaveProperty('id');
      expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
        known.deposit_address,
      );
    });

    it('refuses a customer reference that is too long', async () => {
      await createFor('a'.repeat(120));

      expect(
        await screen.findByText('Enter a customer reference of at most 119 characters.'),
      ).toBeDefined();
      expect(registrations()).toEqual([]);
    });
  });

  it('makes no payment while the active address has no signature of the owner', async () => {
    world.merchant.destinations = [
      await signedDestination(world.merchant, world.owner, {
        address: MY_ADDRESSES.eip155,
        destination: `eip155:1:${FOREIGN_ADDRESS}`,
      }),
    ];
    openApp(world.api, '/test/payments/new');

    expect(
      await screen.findByText(/^Your EVM address could not be confirmed, so no payment can be created/),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Create payment' })).toBeNull();
  });

  it('checks again when no node could tell about a contract wallet', async () => {
    const signer = new EvmTestWallet(`0x${'77'.repeat(32)}`);
    world.merchant.destinations = [await signedDestination(world.merchant, signer)];
    openApp(world.api, '/test/payments/new');
    await screen.findByText(/The owner's signature for the EVM address could not be checked/);
    expect(screen.queryByRole('button', { name: 'Create payment' })).toBeNull();

    answerAsNode({ eth_chainId: '0x2105', eth_call: '0x01' });
    click('Check again');

    expect(await screen.findByRole('button', { name: 'Create payment' })).toBeDefined();
  });

  it('sends the merchant to add an address when there is none', async () => {
    world.merchant.destinations = world.merchant.destinations.map((row) => ({
      ...row,
      status: 'retired',
    }));
    openApp(world.api, '/test/payments/new');

    await screen.findByText(/^You have no active address on an open network/);
    expect(
      screen.getByRole('link', { name: 'Add one under Destinations' }).getAttribute('href'),
    ).toBe('/test/settings/destinations');
  });

  it('starts another payment with an empty share sheet', async () => {
    await open();
    click('Create payment');
    await isShared();

    click('Create another payment');

    expect(await screen.findByRole('button', { name: 'Create payment' })).toBeDefined();
    expectNothingShared();
  });

  it('offers only networks where the merchant has an address in the current mode', async () => {
    world.merchant.destinations = [
      ...world.merchant.destinations,
      await signedDestination(world.merchant, world.owner, {
        network: 'eip155:8453',
        livemode: true,
        address: MY_ADDRESSES.eip155,
      }),
    ];
    await open();

    const options = [...screen.getByLabelText('Network').querySelectorAll('option')];

    expect(options.map(({ value }) => value)).toEqual(['eip155:84532']);
  });

  it('says that a small payment waits', async () => {
    await open();
    saveAs({ warnings: [{ code: 'below_sweep_threshold', message: 'Below 5000000 base units.' }] });

    click('Create payment');

    expect(
      await screen.findByText(/^This is below [\d.]+ USDC, the smallest amount that is forwarded/),
    ).toBeDefined();
  });

  it('offers nothing in live mode while no live network is open', async () => {
    openApp(world.api, '/payments/new', registryWithOpen(NETWORKS.BASE_SEPOLIA));

    expect(await screen.findByText(/^No live network is open yet/)).toBeDefined();
    const toTestMode = within(screen.getByRole('main')).getByRole('link', {
      name: 'Switch to test mode',
    });
    expect(toTestMode.getAttribute('href')).toBe('/test/payments/new');
  });
});

describe('NewPaymentScreen for staff', () => {
  afterEach(closeBrowser);

  it('says that the address is not confirmed for them, and still creates the payment', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/test/payments/new');

    expect(await screen.findByText(/^Your wallet isn't the owner's/)).toBeDefined();
    expect(button('Create payment').disabled).toBe(false);
    click('Create payment');

    await waitFor(() => {
      expect(screen.getByText('Share your payment link')).toBeDefined();
    });
  });
});
