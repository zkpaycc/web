// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeBrowser,
  openApp,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { MY_ADDRESSES, paymentWith } from '../../test/payments.ts';
import { click, confirm, fill, rowsOf, signShownText } from '../../test/page.ts';

const NEW_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

describe('DestinationsScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
  });

  afterEach(closeBrowser);

  async function open(): Promise<HTMLElement> {
    openApp(world.api, '/test/settings/destinations');
    return screen.findByRole('region', { name: 'EVM addresses' });
  }

  const states = (): (readonly [string, string])[] =>
    world.merchant.destinations.map(({ destination, status }) => [
      destination.split(':').at(-1) ?? '',
      status,
    ]);

  it('replaces the address that is changed, and names both in the text', async () => {
    await open();
    click('Change this address');
    fill('New EVM address', NEW_ADDRESS);
    click('Change it with one signature');

    const text = await signShownText();

    await screen.findByText(/^Your EVM address is changed/);
    expect(text).toContain(`New destination: ${NEW_ADDRESS}`);
    expect(text).toContain(`Replaces: ${MY_ADDRESSES.eip155}`);
    expect(states()).toEqual([
      [NEW_ADDRESS, 'active'],
      [MY_ADDRESSES.eip155, 'replaced'],
    ]);
    await waitFor(() => {
      expect(rowsOf('Replaced and retired addresses')[0]?.slice(0, 3)).toEqual([
        'EVM',
        MY_ADDRESSES.eip155,
        'Replaced',
      ]);
    });
  });

  it('keeps both addresses when another one is added', async () => {
    await open();
    click('Add another EVM address');
    fill('New EVM address', NEW_ADDRESS);
    click('Add it with one signature');

    const text = await signShownText();

    await screen.findByText(/While you have more than one, you choose for each link/);
    expect(text).not.toContain('Replaces:');
    expect(states().map(([, status]) => status)).toEqual(['active', 'active']);
  });

  it('retires after a question, and lists the links that still pay the address', async () => {
    const link = await paymentWith();
    world.merchant.payments = [link, await paymentWith({ amount: '1000000' })];
    await open();
    click('Retire');
    expect(screen.getByText(/so you are responsible for which links you share/)).toBeDefined();
    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);

    confirm('Retire this address?', 'Retire it');
    const text = await signShownText();

    expect(text).toContain(`Destination: ${MY_ADDRESSES.eip155}`);
    await screen.findByText(/^One link can be paid again and again/);
    expect(rowsOf('Reusable links to the retired address')).toHaveLength(1);
    expect(states()).toEqual([[MY_ADDRESSES.eip155, 'retired']]);
  });

  it('changes nothing when the question is answered with no', async () => {
    await open();
    click('Retire');

    confirm('Retire this address?', 'Cancel');

    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);
    expect(states()).toEqual([[MY_ADDRESSES.eip155, 'active']]);
  });

  it('says what zkpay refused, and keeps what was typed', async () => {
    await open();
    click('Add another EVM address');
    fill('New EVM address', NEW_ADDRESS);
    world.api.failNext('POST', '/v2/destinations', {
      status: 409,
      body: { error: { code: 'destination_already_active', message: 'It is active already.' } },
    });
    click('Add it with one signature');
    await signShownText();

    expect(await screen.findByText('It is active already.')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>('New EVM address').value).toBe(NEW_ADDRESS);
  });

  it('shows an address without a signature of the owner as an error', async () => {
    world.merchant.destinations = world.merchant.destinations.map((row) => ({
      ...row,
      destination: `eip155:1:${NEW_ADDRESS}`,
    }));

    const evm = await open();

    expect(evm.textContent).toContain("The text that the owner signed doesn't name this EVM address.");
    expect(evm.textContent.replaceAll(/\s/g, '')).not.toContain(NEW_ADDRESS);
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

    const evm = await screen.findByRole('region', { name: 'EVM addresses' });
    expect(within(evm).getByText(/^Your wallet isn't the owner's/)).toBeDefined();
    expect(screen.getByText(/Only the owner can change them/)).toBeDefined();
    expect(screen.queryByRole('button', { name: /Change|Add|Retire/ })).toBeNull();
  });

  it('shows an unconfirmed address when they ask for it', async () => {
    const { api } = await signedInStaff();
    openApp(api, '/test/settings/destinations');
    const evm = await screen.findByRole('region', { name: 'EVM addresses' });
    const shown = () => evm.textContent.replaceAll(/\s/g, '');
    expect(shown()).not.toContain(MY_ADDRESSES.eip155);

    click('Show the address anyway');

    expect(shown()).toContain(MY_ADDRESSES.eip155);
    expect(within(evm).getByText(/^Your wallet isn't the owner's/)).toBeDefined();
  });
});
