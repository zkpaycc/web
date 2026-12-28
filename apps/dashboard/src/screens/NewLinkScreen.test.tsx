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

const SECOND_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const FOREIGN_ADDRESS = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';

describe('NewLinkScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
  });

  afterEach(closeBrowser);

  async function open(path = '/test/links/new'): Promise<void> {
    openApp(world.api, path);
    await screen.findByRole('button', { name: 'Create the link' });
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

  it('suggests USDC on Base, to the address that the owner signed', async () => {
    await open();

    expect(valueOf('Network')).toBe('eip155:84532');
    expect(valueOf('Token')).toBe('USDC');
    expect(valueOf('Amount in USDC')).toBe('10.00');
    expect(screen.getByText('The money goes to')).toBeDefined();
    expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
      MY_ADDRESSES.eip155,
    );
  });

  it('makes the payment here, saves it, and shares what the id says', async () => {
    await open();
    fill('Amount in USDC', '25.5');
    click('Create the link');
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
    });
    expect(screen.getByText('It takes 25.50 USDC on Base Sepolia.')).toBeDefined();
    expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
      saved?.deposit_address,
    );
  });

  it('copies the link that opens the payment for the customer', async () => {
    const copied = copiedTexts();
    await open();
    click('Create the link');
    await isShared();

    click('Copy checkout link');

    await waitFor(() => {
      expect(copied).toEqual([`https://${PAY_HOST}/p/${String(sentIds()[0])}`]);
    });
  });

  it('makes a reusable link when the amount is left empty', async () => {
    await open();
    fill('Amount in USDC', '');
    click('Create the link');

    await isShared();
    expect(registrations()[0]?.body).toMatchObject({ kind: 'reusable' });
    expect(screen.getByText('It takes any amount of USDC on Base Sepolia.')).toBeDefined();
  });

  it.each([
    ['ten', 'Enter the amount as plain digits, for example 10.00.'],
    ['0', 'Enter an amount greater than zero.'],
    ['1.0000001', 'This asset has at most 6 decimals.'],
  ])('refuses the amount %s', async (typed, message) => {
    await open();
    fill('Amount in USDC', typed);
    click('Create the link');

    expect(await screen.findByText(message)).toBeDefined();
    expect(registrations()).toEqual([]);
  });

  it('sends the same payment again when no answer came', async () => {
    await open();
    world.api.failNext('POST', '/v2/payments', 'lost');
    click('Create the link');

    await clickWhenReady('Try again');

    await isShared();
    expect(sentIds()).toHaveLength(2);
    expect(new Set(sentIds()).size).toBe(1);
  });

  it('makes another payment when a field was changed after a failure', async () => {
    await open();
    world.api.failNext('POST', '/v2/payments', 'lost');
    click('Create the link');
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

    click('Create the link');

    expect(
      await screen.findByText(new RegExp(`^This link can't be shared. The ${field} should be`)),
    ).toBeDefined();
    expectNothingShared();
    expect(screen.queryByRole('button', { name: /Try again|Create the link/ })).toBeNull();
  });

  it('takes an answer that differs only in the capitals of an address', async () => {
    await open();
    world.api.replyNext('POST', '/v2/payments', ({ body }) => ({
      status: 201,
      body: {
        ...paymentFromId(String(body['id'])),
        deposit_address: String(body['deposit_address']).toLowerCase(),
      },
    }));

    click('Create the link');

    expect(await isShared()).toBeDefined();
  });

  describe('for a customer', () => {
    async function createFor(customer: string): Promise<void> {
      await open();
      fireEvent.click(screen.getByRole('radio', { name: /^Per customer/ }));
      fill('Your reference for this customer', customer);
      click('Create the link');
    }

    it('saves the reference with a payment of any amount', async () => {
      await createFor(' anna ');

      await isShared();
      expect(registrations()[0]?.body).toMatchObject({
        kind: 'per_customer',
        reference_id: 'customer:anna',
      });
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
      expect(registrations()).toEqual([]);
      expect(screen.getByRole('main').textContent.replaceAll(/\s/g, '')).toContain(
        known.deposit_address,
      );
      expect(world.api.callsTo('GET', '/v2/payments')[0]?.query).toMatchObject({
        reference_id: 'customer:anna',
        network: known.network,
        asset: known.asset,
      });
    });

    it('does not share a known payment that pays another address', async () => {
      world.merchant.payments = [
        {
          ...(await paymentWith({ destination: FOREIGN_ADDRESS })),
          owner: ownerBlock({ reference_id: 'customer:anna' }),
        },
      ];

      await createFor('anna');

      await isShared();
      expect(registrations()).toHaveLength(1);
    });

    it('shares nothing when the reference was not saved', async () => {
      await open();
      fireEvent.click(screen.getByRole('radio', { name: /^Per customer/ }));
      fill('Your reference for this customer', 'anna');
      saveAs({ owner: ownerBlock() });

      click('Create the link');

      expect(await screen.findByText(/The reference_id should be customer:anna/)).toBeDefined();
      expectNothingShared();
    });

    it.each(['', 'a'.repeat(120)])('refuses a reference of the wrong length', async (customer) => {
      await createFor(customer);

      expect(
        await screen.findByText('Enter a customer reference of 1 to 119 characters.'),
      ).toBeDefined();
      expect(registrations()).toEqual([]);
    });
  });

  it('makes no link while one active address has no signature of the owner', async () => {
    world.merchant.destinations = [
      ...world.merchant.destinations,
      await signedDestination(world.merchant, world.owner, {
        address: SECOND_ADDRESS,
        destination: `eip155:1:${FOREIGN_ADDRESS}`,
      }),
    ];
    openApp(world.api, '/test/links/new');

    expect(
      await screen.findByText(/^Your EVM address could not be confirmed, so no link can be created/),
    ).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Create the link' })).toBeNull();
  });

  it('checks again when no node could tell about a contract wallet', async () => {
    const signer = new EvmTestWallet(`0x${'77'.repeat(32)}`);
    world.merchant.destinations = [await signedDestination(world.merchant, signer)];
    openApp(world.api, '/test/links/new');
    await screen.findByText(/The owner's signature for the EVM address could not be checked/);
    expect(screen.queryByRole('button', { name: 'Create the link' })).toBeNull();

    answerAsNode({ eth_chainId: '0x2105', eth_call: '0x01' });
    click('Check again');

    expect(await screen.findByRole('button', { name: 'Create the link' })).toBeDefined();
  });

  it('sends the merchant to add an address when there is none', async () => {
    world.merchant.destinations = world.merchant.destinations.map((row) => ({
      ...row,
      status: 'retired',
    }));
    openApp(world.api, '/test/links/new');

    await screen.findByText(/^You have no active address on an open network/);
    expect(
      screen.getByRole('link', { name: 'Add one under Destinations' }).getAttribute('href'),
    ).toBe('/test/settings/destinations');
  });

  it('starts another link with an empty share sheet', async () => {
    await open();
    click('Create the link');
    await isShared();

    click('Create another link');

    expect(await screen.findByRole('button', { name: 'Create the link' })).toBeDefined();
    expectNothingShared();
  });

  it('lets the merchant choose between two addresses of one family', async () => {
    const second = await signedDestination(world.merchant, world.owner, { address: SECOND_ADDRESS });
    world.merchant.destinations = [...world.merchant.destinations, second];
    await open();

    fill('Which of your addresses gets the money', second.id);
    click('Create the link');

    await isShared();
    expect(world.merchant.payments[0]?.destination).toBe(`eip155:84532:${SECOND_ADDRESS}`);
  });

  it('offers only networks where the merchant has an address', async () => {
    await open();

    const options = [...screen.getByLabelText('Network').querySelectorAll('option')];

    expect(options.map(({ value }) => value).every((value) => value.startsWith('eip155:'))).toBe(true);
    expect(options.length).toBeGreaterThan(1);
  });

  it('says that a small payment waits', async () => {
    await open();
    saveAs({ warnings: [{ code: 'below_sweep_threshold', message: 'Below 5000000 base units.' }] });

    click('Create the link');

    expect(
      await screen.findByText(/^This is below [\d.]+ USDC, the smallest amount that is forwarded/),
    ).toBeDefined();
  });

  it('offers nothing in live mode while no live network is open', async () => {
    openApp(world.api, '/links/new', registryWithOpen(NETWORKS.BASE_SEPOLIA));

    expect(await screen.findByText(/^No live network is open yet/)).toBeDefined();
    const toTestMode = within(screen.getByRole('main')).getByRole('link', {
      name: 'Switch to test mode',
    });
    expect(toTestMode.getAttribute('href')).toBe('/test/links/new');
  });
});

describe('NewLinkScreen for staff', () => {
  afterEach(closeBrowser);

  it('says that the address is not confirmed for them, and still makes the link', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/test/links/new');

    expect(await screen.findByText(/^Your wallet isn't the owner's/)).toBeDefined();
    expect(button('Create the link').disabled).toBe(false);
    click('Create the link');

    await waitFor(() => {
      expect(screen.getByText('Share your payment link')).toBeDefined();
    });
  });
});
