// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { ownerBlock, paymentWith } from '../../test/payments.ts';
import { click } from '../../test/page.ts';
import type { Payment } from '../api/types.ts';

describe('HomeScreen', () => {
  let world: World;
  let payment: Payment;

  const paymentOfToday = (overrides: Partial<Payment> = {}): Promise<Payment> =>
    paymentWith({}, { created_at: new Date().toISOString(), ...overrides });

  beforeEach(async () => {
    world = await signedInOwner();
    payment = await paymentOfToday();
  });

  afterEach(closeBrowser);

  async function card(label: string): Promise<HTMLElement> {
    const link = await screen.findByRole('link', { name: label });
    return link.parentElement ?? link;
  }

  async function numberOn(label: string, wanted: string): Promise<void> {
    expect(await within(await card(label)).findByText(wanted)).toBeDefined();
  }

  it('counts the payments of the mode that is on', async () => {
    world.merchant.payments = [payment, await paymentOfToday({ livemode: true }), await paymentOfToday()];

    openApp(world.api, '/test');

    await numberOn('Payments created in 7 days', '2');
    await numberOn('Active destinations', '1');
  });

  it('leaves out payments that are older than the days it names', async () => {
    world.merchant.payments = [{ ...payment, created_at: '2025-01-01T10:00:00Z' }];

    openApp(world.api, '/test');

    await numberOn('Payments created in 7 days', '0');
  });

  it('says that there are more than it counted', async () => {
    world.merchant.payments = await Promise.all(Array.from({ length: 101 }, () => paymentOfToday()));

    openApp(world.api, '/test');

    await numberOn('Payments created in 7 days', '100+');
  });

  it('counts what still needs a decision', async () => {
    world.merchant.payments = [
      await paymentOfToday({ amount_status: 'partial' }),
      await paymentOfToday({ amount_status: 'partial', owner: ownerBlock({ resolution: 'ignored' }) }),
      payment,
    ];

    openApp(world.api, '/test');

    await numberOn('Needs attention', '1');
  });

  it('shows a failure in its own card, and no zero', async () => {
    world.merchant.payments = [payment];
    world.api.failNext('GET', '/v2/payments', { status: 503 });
    openApp(world.api, '/test');

    const created = await card('Payments created in 7 days');
    await within(created).findByText(/zkpay answered with error 503/);
    expect(within(created).queryByText('0')).toBeNull();
    await numberOn('Needs attention', '0');
    click('Try again');

    await numberOn('Payments created in 7 days', '1');
  });

  it('shows a setup callout in live mode when the owner has no active live destinations', async () => {
    openApp(world.api, '/');

    expect(
      await screen.findByText('Set your live destinations before taking real payments'),
    ).toBeDefined();
    await numberOn('Active destinations', '0');
  });
});
