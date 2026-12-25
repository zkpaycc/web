// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { savedFiles } from '../../test/downloads.ts';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { ownerBlock, paymentWith } from '../../test/payments.ts';
import { click, fill, follow, rowsOf, valueOf } from '../../test/page.ts';
import type { Payment } from '../api/types.ts';

const TABLE = 'Payments, the newest first';

describe('PaymentsScreen', () => {
  let world: World;
  let payment: Payment;

  beforeEach(async () => {
    world = await signedInOwner();
    payment = await paymentWith({ amount: '25000000' });
    world.merchant.payments = [payment];
  });

  afterEach(closeBrowser);

  async function open(search = ''): Promise<void> {
    openApp(world.api, `/test/payments${search}`);
    await screen.findByRole('table', { name: TABLE });
  }

  const lastQuery = () => world.api.callsTo('GET', '/v2/payments').at(-1)?.query;

  it('shows amounts in the token, and states in the words of a merchant', async () => {
    world.merchant.payments = [
      {
        ...payment,
        status: 'partial',
        settlement_status: 'forwarded',
        owner: ownerBlock({ reference_id: 'order 7' }),
      },
    ];

    await open();

    const [row = []] = rowsOf(TABLE);
    expect(row[1]?.replaceAll(/\W/g, '')).toContain(payment.ref.replaceAll(/\W/g, ''));
    expect(row.slice(2, 4)).toEqual(['One-time', '25.00 USDC']);
    expect(row[4]).toContain('Base Sepolia');
    expect(row[5]).toContain('Paid in part');
    expect(row.slice(6)).toEqual(['Sent to you', 'order 7', 'Matches your pinned list']);
  });

  it('marks a payment that pays an address which is not in the account', async () => {
    const foreign = await paymentWith({ destination: `0x${'9'.repeat(40)}` });
    world.merchant.payments = [foreign];

    await open();

    expect(rowsOf(TABLE)[0]?.at(-1)).toMatch(/^Not your address: it pays 0x9999/);
  });

  it('shows a failure, and not an empty list', async () => {
    world.api.failNext('GET', '/v2/payments', { status: 503 });
    openApp(world.api, '/test/payments');

    await screen.findByText(/zkpay answered with error 503/);
    expect(screen.queryByText('No payments here yet.')).toBeNull();
    click('Try again');

    expect(await screen.findByRole('table', { name: TABLE })).toBeDefined();
  });

  it('puts the filters into the address, and asks for whole days', async () => {
    await open();
    fill('Status', 'waiting');
    fill('Network', 'eip155:84532');
    fill('Kind', 'single');
    fill('Created from', '2026-12-18');
    fill('Created to', '2026-12-18');
    click('Search');

    await waitFor(() => {
      expect(window.location.search).toBe(
        '?status=waiting&network=eip155%3A84532&kind=single&created_from=2026-12-18&created_to=2026-12-18',
      );
    });
    expect(lastQuery()).toEqual({
      status: 'waiting',
      network: 'eip155:84532',
      kind: 'single',
      created_from: new Date('2026-12-18T00:00:00').toISOString(),
      created_to: new Date('2026-12-19T00:00:00').toISOString(),
      livemode: 'false',
    });
  });

  it('keeps the filters on the next page, without those nobody searched for', async () => {
    world.merchant.payments = Array.from({ length: 30 }, () => payment);
    await open('?status=waiting');
    fill('Kind', 'reusable');

    follow('Older');

    await waitFor(() => {
      expect(rowsOf(TABLE)).toHaveLength(5);
    });
    expect(lastQuery()).toEqual({ status: 'waiting', livemode: 'false', cursor: '25' });
    expect(valueOf('Status')).toBe('waiting');
    follow('Newest');
    await waitFor(() => {
      expect(rowsOf(TABLE)).toHaveLength(25);
    });
  });

  it('opens a payment at once when its whole id is typed', async () => {
    openApp(world.api, '/payments');
    await screen.findByText('No payments here yet.');
    fill('Search', ` ${payment.id.toUpperCase()} `);
    click('Search');

    await waitFor(() => {
      expect(window.location.pathname).toBe(`/test/payments/${payment.id}`);
    });
  });

  it('names a mistake in an id without asking zkpay', async () => {
    await open();
    const asked = world.api.calls.length;
    fill('Search', `${payment.id.slice(0, -1)}${payment.id.endsWith('q') ? 'p' : 'q'}`);
    click('Search');

    expect(
      await screen.findByText('This payment id has a mistake in it. Copy it again.'),
    ).toBeDefined();
    expect(world.api.calls).toHaveLength(asked);
  });

  it('saves the payments of this mode, up to now, as a file', async () => {
    const files = savedFiles();
    await open();

    click('Download the last 366 days (CSV)');

    await waitFor(() => {
      expect(files.map(({ name }) => name)).toEqual(['zkpay-payments-test.csv']);
    });
    const [call] = world.api.callsTo('GET', '/v2/exports');
    const days = (Date.parse(call?.query['to'] ?? '') - Date.parse(call?.query['from'] ?? '')) / 864e5;
    expect(call?.query).toMatchObject({ livemode: 'false', format: 'csv' });
    expect(days).toBe(366);
  });

  it('saves no file when the download fails', async () => {
    const files = savedFiles();
    await open();
    world.api.failNext('GET', '/v2/exports', { status: 503 });

    click('Download the last 366 days (CSV)');

    expect(await screen.findByText(/zkpay answered with error 503/)).toBeDefined();
    expect(files).toEqual([]);
  });
});
