// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeBrowser,
  openApp,
  signedDestination,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { MY_ADDRESSES, paymentWith, REGISTRY } from '../../test/payments.ts';
import { click, clickWhenReady, confirm, fill, rowsOf, signShownText } from '../../test/page.ts';

const NEW_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const EVM_TESTNETS = REGISTRY.networks.filter(
  (network) => network.family === 'eip155' && network.testnet,
);

describe('DestinationsScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
  });

  afterEach(closeBrowser);

  async function open(path = '/test/settings/destinations'): Promise<HTMLElement> {
    openApp(world.api, path);
    return screen.findByRole('region', { name: 'Base Sepolia destination' });
  }

  const states = (): (readonly [string, string, string])[] =>
    world.merchant.destinations.map(({ network, destination, status }) => [
      network,
      destination.split(':').at(-1) ?? '',
      status,
    ]);

  it('replaces the active address automatically, and names mode, network and both in the signed text', async () => {
    const base = await open();
    fireEvent.click(within(base).getByRole('button', { name: 'Change this address' }));
    fill('New Base Sepolia address', NEW_ADDRESS);
    click('Change it with one signature');

    const text = await signShownText();

    await screen.findByText(/^Your Base Sepolia address is changed/);
    expect(text).toContain('Mode: test');
    expect(text).toContain('Network: Base Sepolia (eip155:84532)');
    expect(text).toContain(`New destination: ${NEW_ADDRESS}`);
    expect(text).toContain(`Replaces: ${MY_ADDRESSES.eip155}`);
    expect(states()).toEqual([
      ['eip155:84532', NEW_ADDRESS, 'active'],
      ['eip155:84532', MY_ADDRESSES.eip155, 'replaced'],
    ]);
    await waitFor(() => {
      expect(rowsOf('Replaced and retired addresses')[0]?.slice(0, 3)).toEqual([
        'Base Sepolia',
        MY_ADDRESSES.eip155,
        'Replaced',
      ]);
    });
  });

  it('keeps test edits isolated from live destinations', async () => {
    world.merchant.destinations = [
      ...world.merchant.destinations,
      await signedDestination(world.merchant, world.owner, {
        network: 'eip155:8453',
        livemode: true,
        address: MY_ADDRESSES.eip155,
      }),
    ];
    const base = await open('/test/settings/destinations');
    fireEvent.click(within(base).getByRole('button', { name: 'Change this address' }));
    fill('New Base Sepolia address', NEW_ADDRESS);
    click('Change it with one signature');
    await signShownText();

    await screen.findByText(/^Your Base Sepolia address is changed/);
    expect(states()).toEqual([
      ['eip155:84532', NEW_ADDRESS, 'active'],
      ['eip155:84532', MY_ADDRESSES.eip155, 'replaced'],
      ['eip155:8453', MY_ADDRESSES.eip155, 'active'],
    ]);
  });

  it('shows one unified EVM card when every network in the mode uses the same address, and batches changes with one signature skipping unchanged ones', async () => {
    world.merchant.destinations = await Promise.all(
      EVM_TESTNETS.map((network) =>
        signedDestination(world.merchant, world.owner, {
          network: network.caip2,
          livemode: false,
          address: MY_ADDRESSES.eip155,
        }),
      ),
    );
    openApp(world.api, '/test/settings/destinations');

    const card = await screen.findByRole('region', { name: 'EVM destinations' });
    expect(within(card).getByText('Your EVM testnet address')).toBeDefined();
    expect(within(card).getByRole('button', { name: 'Manage each network separately' })).toBeDefined();

    click('Change EVM address');
    fill('New EVM testnet address', NEW_ADDRESS);
    click(`Set on ${String(EVM_TESTNETS.length)} networks with one signature`);
    const text = await signShownText();

    expect(text).toContain('zkpay: set destinations');
    expect(text).toContain('Mode: test');
    for (const network of EVM_TESTNETS) {
      expect(text).toContain(`${network.name} (${network.caip2}), replaces ${MY_ADDRESSES.eip155}`);
    }
    await waitFor(() => {
      const active = world.merchant.destinations.filter((row) => row.status === 'active');
      expect(active).toHaveLength(EVM_TESTNETS.length);
      expect(active.every((row) => row.destination.endsWith(`:${NEW_ADDRESS}`))).toBe(true);
    });
  });

  it('skips networks that already match the typed address in batch mode', async () => {
    world.merchant.destinations = await Promise.all(
      EVM_TESTNETS.map((network, index) =>
        signedDestination(world.merchant, world.owner, {
          network: network.caip2,
          livemode: false,
          address: index === 0 ? NEW_ADDRESS : MY_ADDRESSES.eip155,
        }),
      ),
    );
    openApp(world.api, '/test/settings/destinations');

    await clickWhenReady('Set one address for multiple networks');
    fill('New EVM testnet address', NEW_ADDRESS);
    click(`Set on ${String(EVM_TESTNETS.length)} networks with one signature`);
    const text = await signShownText();

    expect(text).not.toContain(EVM_TESTNETS[0]?.caip2 ?? '');
    for (const network of EVM_TESTNETS.slice(1)) {
      expect(text).toContain(`${network.name} (${network.caip2})`);
    }
  });

  it('has no button to add a second active address for the same network', async () => {
    await open();

    expect(screen.queryByRole('button', { name: /Add another/ })).toBeNull();
  });

  it('retires after a question, and lists the channels that still pay the address', async () => {
    const channel = await paymentWith();
    world.merchant.payments = [channel, await paymentWith({ amount: '1000000' })];
    const base = await open();
    fireEvent.click(within(base).getByRole('button', { name: 'Retire' }));
    expect(screen.getByText(/so you are responsible for which links you share/)).toBeDefined();
    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);

    confirm('Retire this Base Sepolia address?', 'Retire it');
    const text = await signShownText();

    expect(text).toContain('Mode: test');
    expect(text).toContain('Network: Base Sepolia (eip155:84532)');
    expect(text).toContain(`Destination: ${MY_ADDRESSES.eip155}`);
    await screen.findByText(/^One payment channel can still receive payments/);
    expect(rowsOf('Payment channels to the retired address')).toHaveLength(1);
    expect(states()).toEqual([['eip155:84532', MY_ADDRESSES.eip155, 'retired']]);
  });

  it('changes nothing when the question is answered with no', async () => {
    const base = await open();
    fireEvent.click(within(base).getByRole('button', { name: 'Retire' }));

    confirm('Retire this Base Sepolia address?', 'Cancel');

    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);
    expect(states()).toEqual([['eip155:84532', MY_ADDRESSES.eip155, 'active']]);
  });

  it('allows the owner to retire a replaced past address', async () => {
    const base = await open();
    fireEvent.click(within(base).getByRole('button', { name: 'Change this address' }));
    fill('New Base Sepolia address', NEW_ADDRESS);
    click('Change it with one signature');
    await signShownText();

    const pastTable = await screen.findByRole('table', { name: 'Replaced and retired addresses' });
    fireEvent.click(within(pastTable).getByRole('button', { name: 'Retire' }));
    confirm('Retire this past address?', 'Retire it');
    await signShownText();

    await waitFor(() => {
      expect(states()).toEqual([
        ['eip155:84532', NEW_ADDRESS, 'active'],
        ['eip155:84532', MY_ADDRESSES.eip155, 'retired'],
      ]);
    });
  });

  it('says what zkpay refused, and keeps what was typed', async () => {
    const base = await open();
    fireEvent.click(within(base).getByRole('button', { name: 'Change this address' }));
    fill('New Base Sepolia address', NEW_ADDRESS);
    world.api.failNext('POST', '/v2/destinations', {
      status: 409,
      body: { error: { code: 'destination_already_active', message: 'It is active already.' } },
    });
    click('Change it with one signature');
    await signShownText();

    expect(await screen.findByText('It is active already.')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>('New Base Sepolia address').value).toBe(
      NEW_ADDRESS,
    );
  });

  it('shows an address without a signature of the owner as an error', async () => {
    world.merchant.destinations = world.merchant.destinations.map((row) => ({
      ...row,
      destination: `eip155:84532:${NEW_ADDRESS}`,
    }));

    const base = await open();

    expect(base.textContent).toContain("The text that the owner signed doesn't name this EVM address.");
    expect(base.textContent.replaceAll(/\s/g, '')).not.toContain(NEW_ADDRESS);
  });

  it('leads to the history', async () => {
    await open();

    const link = screen.getByRole('link', { name: 'History' });
    expect(link.getAttribute('href')).toBe('/test/settings/destinations/history');
  });
});

describe('DestinationsScreen for staff', () => {
  afterEach(closeBrowser);

  it('shows the addresses as unconfirmed, with nothing to change', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/test/settings/destinations');

    const base = await screen.findByRole('region', { name: 'Base Sepolia destination' });
    expect(within(base).getByText(/^Your wallet isn't the owner's/)).toBeDefined();
    expect(screen.getByText(/Only the owner can change them/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Change|Set|Retire/ })).toBeNull();
  });

  it('shows an unconfirmed address when they ask for it', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/test/settings/destinations');
    const base = await screen.findByRole('region', { name: 'Base Sepolia destination' });
    const shown = () => base.textContent.replaceAll(/\s/g, '');
    expect(shown()).not.toContain(MY_ADDRESSES.eip155);

    click('Show the address anyway');

    expect(shown()).toContain(MY_ADDRESSES.eip155);
    expect(within(base).getByText(/^Your wallet isn't the owner's/)).toBeDefined();
  });
});
