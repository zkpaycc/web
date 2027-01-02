// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeBrowser,
  openApp,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { click, fill, valueOf } from '../../test/page.ts';

const FIELD = 'Accept payments that are short by up to (%)';

describe('PaymentSettingsScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner({ toleranceBps: 150 });
    openApp(world.api, '/settings/payments');
    await screen.findByLabelText(FIELD);
  });

  afterEach(closeBrowser);

  const changes = () => world.api.callsTo('PATCH', '/v2/merchants/me/settings');

  it('shows the saved percentage, and saves another one', async () => {
    expect(valueOf(FIELD)).toBe('1.5');
    fill(FIELD, '0.25');
    click('Save allowance');

    expect(await screen.findByText(/^Saved\. Applies to payments created/)).toBeDefined();
    expect(world.merchant.toleranceBps).toBe(25);
    expect(valueOf(FIELD)).toBe('0.25');
  });

  it('saves nothing when the field holds no percentage', async () => {
    fill(FIELD, 'abc');
    click('Save allowance');

    expect(await screen.findByText(/^Enter a percentage from 0 to 10/)).toBeDefined();
    expect(changes()).toEqual([]);
  });

  it('does not call a failed change saved', async () => {
    fill(FIELD, '1');
    world.api.failNext('PATCH', '/v2/merchants/me/settings', 'lost');
    click('Save allowance');

    expect(await screen.findByText(/^No answer from zkpay/)).toBeDefined();
    expect(screen.queryByText(/^Saved/)).toBeNull();
    expect(valueOf(FIELD)).toBe('1');
  });

  it.each([
    ['60', 60],
    ['0', 0],
  ])('sends customers back by itself after %s seconds', async (typed, seconds) => {
    fill('Automatic return after', typed);
    click('Save checkout speed');

    expect(await screen.findByText(/^Saved/)).toBeDefined();
    expect(changes()[0]?.body).toMatchObject({ auto_redirect_seconds: seconds });
  });

  it('fills in a common time with one click, and says which one is chosen', () => {
    click('5s');

    expect(screen.getByLabelText<HTMLInputElement>('Automatic return after').value).toBe('5');
    expect(screen.getByRole('button', { name: '5s' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Off' }).getAttribute('aria-pressed')).toBe('false');
  });

  it.each(['61', '-1', '2.5', ''])('refuses "%s" as the seconds of an automatic return', async (typed) => {
    fill('Automatic return after', typed);
    click('Save checkout speed');

    expect(await screen.findByText('Enter a whole number of seconds from 0 to 60.')).toBeDefined();
    expect(changes()).toEqual([]);
  });

  it('takes the note about the last change away when the field changes', async () => {
    fill(FIELD, '1');
    click('Save allowance');
    await screen.findByText(/^Saved/);

    fill(FIELD, '2');

    expect(screen.queryByText(/^Saved/)).toBeNull();
  });
});

describe('PaymentSettingsScreen for staff', () => {
  afterEach(closeBrowser);

  it('names the percentage, with nothing to change', async () => {
    const { api, merchant } = await signedInStaff();
    merchant.toleranceBps = 100;
    openApp(api, '/settings/payments');

    expect(await screen.findByText(/short by at most 1% still counts as paid/)).toBeDefined();
    expect(screen.queryByLabelText(FIELD)).toBeNull();
  });
});
