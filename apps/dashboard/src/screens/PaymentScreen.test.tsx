// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeBrowser,
  openApp,
  PAY_HOST,
  signedInOwner,
  type World,
} from '../../test/open-app.tsx';
import { paymentWith, transferOf } from '../../test/payments.ts';
import { click, rowsOf } from '../../test/page.ts';
import { addressOf, shortAddress } from '../accounts.ts';
import type { Payment } from '../api/types.ts';

const OTHER_ADDRESS = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const ARRIVED = 'Transfers to the payment address';
const SENT = 'Transfers to your address';

describe('PaymentScreen', () => {
  let world: World;
  let payment: Payment;

  beforeEach(async () => {
    world = await signedInOwner();
    payment = await paymentWith({ amount: '25000000' });
  });

  afterEach(closeBrowser);

  async function open(shown: Partial<Payment> = {}): Promise<HTMLElement> {
    world.merchant.payments = [{ ...payment, ...shown }];
    openApp(world.api, `/test/payments/${payment.id}`);
    await screen.findByRole('heading', { name: `Payment ${payment.ref}` });
    return screen.getByRole('main');
  }

  it('shows the address that follows from the id, and a link to it', async () => {
    const page = await open();

    expect(page.textContent.replaceAll(/\s/g, '')).toContain(payment.deposit_address);
    expect(screen.getByRole('button', { name: 'Copy checkout link' })).toBeDefined();
    expect(screen.getByRole('link', { name: /Open in explorer/ }).getAttribute('href')).toBe(
      `https://${PAY_HOST}/x/${payment.id}`,
    );
  });

  it.each([
    ['deposit address', { deposit_address: OTHER_ADDRESS }, 'The deposit_address should be'],
    ['destination', { destination: `eip155:84532:${OTHER_ADDRESS}` }, 'The destination should be'],
    ['amount', { amount: '1' }, 'The amount should be 25000000, but zkpay has 1.'],
    ['token', { asset: 'eip155:84532/slip44:60' }, 'The asset should be'],
  ])('shares nothing when zkpay names another %s than the id', async (_, changed, reason) => {
    const page = await open(changed);

    expect(page.textContent).toContain(`Don't share or pay this payment. ${reason}`);
    expect(screen.queryByRole('button', { name: 'Copy checkout link' })).toBeNull();
    expect(page.querySelector('svg[role="img"]')).toBeNull();
  });

  it('takes an address that differs only in its capitals', async () => {
    await open({ deposit_address: payment.deposit_address.toLowerCase() });

    expect(screen.getByRole('button', { name: 'Copy checkout link' })).toBeDefined();
  });

  it('speaks to the merchant about money that is short', async () => {
    const page = await open({
      status: 'partial',
      received: { confirmed: '10000000', pending: '2500000' },
    });

    expect(page.textContent).toContain('The customer sent less than you asked for.');
    expect(page.textContent).toContain('10.00 USDC, and 2.50 USDC that is not confirmed yet');
  });

  it('lists what arrived, unknown tokens in their smallest unit', async () => {
    const unknown = `eip155:84532/erc20:${OTHER_ADDRESS}`;
    await open({
      transfers: [
        transferOf(payment, '10000000'),
        transferOf(payment, '5', { asset: unknown, from: null, status: 'detected' }),
      ],
    });

    const rows = rowsOf(ARRIVED).map(([, amount, , from, state]) => [amount, from, state]);
    expect(rows).toEqual([
      ['5 smallest units of unknown token 0x90F7...b906', 'Unknown', 'Not confirmed yet'],
      ['10.00 USDC', shortAddress(OTHER_ADDRESS), 'Confirmed'],
    ]);
  });

  it('says that the network undid a transfer', async () => {
    await open({ transfers: [transferOf(payment, '25000000', { status: 'dropped' })] });

    expect(rowsOf(ARRIVED).map((cells) => cells[4])).toEqual(['Undone by the network']);
  });

  it('says the same about a transfer on a small screen', async () => {
    vi.stubGlobal('innerWidth', 375);
    await open({ transfers: [transferOf(payment, '25000000', { status: 'dropped' })] });

    const cards = within(screen.getByRole('list', { name: ARRIVED }));
    expect(cards.getByText('Undone by the network')).toBeDefined();
  });

  it('tells money that reached the merchant from money that did not', async () => {
    const forward = {
      asset: payment.asset,
      block_time: '2026-12-18T14:10:00Z',
      fee_amount: '125000',
      merchant_amount: '24875000',
      network: payment.network,
      swept_by: OTHER_ADDRESS,
      tx_hash: `0x${'22'.repeat(32)}`,
    };
    await open({
      settlements: [
        { ...forward, kind: 'swept' },
        { ...forward, kind: 'deferred', swept_by: world.owner.address },
      ],
    });

    const destination = shortAddress(addressOf(payment.destination));
    const table = screen.getByRole('table', { name: SENT });
    const rows = rowsOf(SENT).map((cells) => cells.slice(1, 4));
    expect(rows).toEqual([
      ['24.875 USDC', destination, 'Could not deliver'],
      ['24.875 USDC', destination, 'Sent'],
    ]);
    expect(table.textContent).not.toContain('0.125 USDC');
  });

  it('records a decision, and takes it back', async () => {
    await open({ status: 'partial', amount_status: 'partial' });

    click('Accept as paid');
    await screen.findByText('You accepted it as paid.');
    expect(world.merchant.payments[0]?.owner?.resolution).toBe('marked_paid');
    click('Undo');

    expect(await screen.findByRole('button', { name: 'Accept as paid' })).toBeDefined();
    expect(world.merchant.payments[0]?.owner?.resolution).toBeNull();
  });

  it('asks for no decision about a payment that went as asked', async () => {
    await open({ status: 'paid' });

    expect(screen.queryByRole('button', { name: 'Accept as paid' })).toBeNull();
  });

  it('says so when there is no such payment', async () => {
    openApp(world.api, '/test/payments/unknown');

    const alert = await screen.findByText('There is no payment with this id.');
    expect(within(alert.parentElement ?? alert).queryByRole('table')).toBeNull();
  });
});
