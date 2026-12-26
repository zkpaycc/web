// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { savedFiles } from '../../test/downloads.ts';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { MY_ADDRESSES, paymentWith } from '../../test/payments.ts';
import { click, fill, follow, rowsOf } from '../../test/page.ts';
import type { Forward, Payment } from '../api/types.ts';

const TABLE = 'Forwards, the newest first';
const SECOND_ADDRESS = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

describe('ForwardsScreen', () => {
  let world: World;
  let payment: Payment;
  let forward: Forward;

  beforeEach(async () => {
    vi.spyOn(console, 'error');
    world = await signedInOwner();
    payment = await paymentWith({ amount: '25000000' });
    forward = {
      asset: payment.asset,
      network: payment.network,
      destination: MY_ADDRESSES.eip155,
      block_time: '2026-12-18T14:10:00Z',
      gross_amount: '25000000',
      fee_amount: '125000',
      net_amount: '24875000',
      swept_by: world.owner.address,
      tx_hash: `0x${'22'.repeat(32)}`,
      payments: [
        {
          id: payment.id,
          digest: payment.digest,
          ref: payment.ref,
          reference_id: 'order 7',
          merchant_amount: '24875000',
          fee_amount: '125000',
        },
      ],
    };
    world.merchant.forwards = [forward];
  });

  afterEach(closeBrowser);

  async function open(): Promise<void> {
    openApp(world.api, '/test/forwards');
    await screen.findByRole('table', { name: TABLE });
  }

  it('shows what reached the merchant, the fee and both together', async () => {
    await open();

    const [row = []] = rowsOf(TABLE);
    expect(row.slice(2, 6)).toEqual([
      '0x3C44...93BC',
      '24.875 USDC',
      '0.125 USDC',
      '25.00 USDC',
    ]);
    expect(row[7]).toBe('You');
  });

  it('shows one transaction to two addresses of the merchant as two rows', async () => {
    world.merchant.forwards = [forward, { ...forward, destination: SECOND_ADDRESS }];
    await open();

    expect(rowsOf(TABLE).map((row) => row[2])).toEqual(['0x3C44...93BC', '0x15d3...6A65']);
    expect(console.error).not.toHaveBeenCalled();
  });

  it('leads to the payments whose money it carried', async () => {
    await open();

    click('1 payment');

    const link = screen.getByRole('link', { name: new RegExp(payment.ref.slice(0, 4)) });
    expect(link.getAttribute('href')).toBe(`/test/payments/${payment.id}`);
    expect(link.parentElement?.textContent).toContain('24.875 USDC, fee 0.125 USDC, order 7');
  });

  it('shows one network, and keeps to it on the next page', async () => {
    world.merchant.forwards = [
      ...Array.from({ length: 30 }, (_, index) => ({ ...forward, tx_hash: `0x${String(index)}` })),
      { ...forward, network: 'eip155:97', tx_hash: '0xother' },
    ];
    await open();
    fill('Network', 'eip155:84532');
    await waitFor(() => {
      expect(window.location.search).toBe('?network=eip155%3A84532');
    });
    await screen.findByRole('table', { name: TABLE });

    follow('Older');

    await waitFor(() => {
      expect(rowsOf(TABLE)).toHaveLength(5);
    });
    expect(world.api.callsTo('GET', '/v2/forwards').at(-1)?.query).toEqual({
      network: 'eip155:84532',
      livemode: 'false',
      cursor: '25',
    });
  });

  it('shows a failure, and not an empty list', async () => {
    world.api.failNext('GET', '/v2/forwards', { status: 503 });
    openApp(world.api, '/test/forwards');

    expect(await screen.findByText(/zkpay answered with error 503/)).toBeDefined();
    expect(screen.queryByText('Nothing was forwarded yet.')).toBeNull();
  });

  it('saves all of them as a file', async () => {
    const files = savedFiles();
    await open();

    click('Download the last 366 days (CSV)');

    await waitFor(() => {
      expect(files.map(({ name }) => name)).toEqual(['zkpay-forwards-test.csv']);
    });
    expect(world.api.callsTo('GET', '/v2/forwards').at(-1)?.query).toMatchObject({
      format: 'csv',
      livemode: 'false',
    });
  });
});
