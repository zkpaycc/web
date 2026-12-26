// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { paymentWith } from '../../test/payments.ts';
import { click, fill, rowsOf } from '../../test/page.ts';
import type { Payment } from '../api/types.ts';

const TABLE = 'Payments that need a decision, the newest first';

describe('ExceptionsScreen', () => {
  let world: World;
  let payment: Payment;

  beforeEach(async () => {
    world = await signedInOwner();
    payment = await paymentWith({ amount: '25000000' });
    world.merchant.payments = [
      payment,
      {
        ...payment,
        id: (await paymentWith({ amount: '5000000' })).id,
        exceptions: ['partial', 'wrong_network'],
        received: { confirmed: '10000000', pending: '0' },
      },
    ];
  });

  afterEach(closeBrowser);

  async function open(): Promise<void> {
    openApp(world.api, '/test/exceptions');
    await screen.findByRole('table', { name: TABLE });
  }

  it('lists only what needs a decision, with every reason', async () => {
    await open();

    const rows = rowsOf(TABLE);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.[2]).toContain('Paid in part');
    expect(rows[0]?.[2]).toContain("zkpay doesn't send this on.");
    expect(rows[0]?.slice(3, 5)).toEqual(['25.00 USDC', '10.00 USDC']);
  });

  it('shows a failure, and does not say that nothing is left to do', async () => {
    world.api.failNext('GET', '/v2/payments', { status: 503 });
    openApp(world.api, '/test/exceptions');

    expect(await screen.findByText(/zkpay answered with error 503/)).toBeDefined();
    expect(screen.queryByText('Nothing needs a decision.')).toBeNull();
  });

  it('keeps a decided payment in its place, so that it can be undone', async () => {
    await open();

    click('Dismiss');
    await screen.findByText('You dismissed it.');
    expect(rowsOf(TABLE)).toHaveLength(1);
    click('Undo');

    expect(await screen.findByRole('button', { name: 'Dismiss' })).toBeDefined();
  });

  it('says so when a decision was not saved', async () => {
    await open();
    const { id = '' } = world.merchant.payments[1] ?? {};
    world.api.failNext('POST', `/v2/payments/${id}/resolution`, 'lost');

    click('Accept as paid');

    expect(await screen.findByText(/^No answer from zkpay/)).toBeDefined();
    expect(screen.getByRole('button', { name: 'Accept as paid' })).toBeDefined();
  });

  it('asks for one reason', async () => {
    await open();

    fill('Show', 'wrong_network');

    await waitFor(() => {
      expect(world.api.callsTo('GET', '/v2/payments').at(-1)?.query).toEqual({
        exception: 'wrong_network',
        livemode: 'false',
      });
    });
  });
});
