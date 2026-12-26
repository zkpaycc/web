// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { afterEach, expect, describe, it } from 'vitest';
import { closeBrowser, openApp, signedInOwner } from '../../test/open-app.tsx';
import { paymentWith } from '../../test/payments.ts';

describe('LinksScreen', () => {
  afterEach(closeBrowser);

  it('offers a link only for payments that pay the merchant', async () => {
    const { api, merchant } = await signedInOwner();
    const mine = await paymentWith({ amount: '25000000' });
    const foreign = await paymentWith({ destination: `0x${'9'.repeat(40)}` });
    merchant.payments = [mine, foreign];

    openApp(api, '/test/links');

    const table = await screen.findByRole('table', { name: 'Payment links, the newest first' });
    const [, first, second] = within(table).getAllByRole('row');
    expect(first && within(first).getByRole('button', { name: 'Copy checkout link' })).toBeDefined();
    expect(second && within(second).queryByRole('button')).toBeNull();
    expect(second?.textContent).toContain('Not your address');
  });

  it('keeps test links out of live mode', async () => {
    const { api, merchant } = await signedInOwner();
    merchant.payments = [await paymentWith({ amount: '25000000' })];
    openApp(api, '/links');

    expect(await screen.findByText('No payment links yet.')).toBeDefined();
  });
});
