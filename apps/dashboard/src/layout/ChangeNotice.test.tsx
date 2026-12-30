// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DestinationChange } from '../api/types.ts';
import { closeBrowser, openApp, signedInOwner } from '../../test/open-app.tsx';

const OLD = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const NEW = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';
const DAY_MS = 24 * 60 * 60 * 1000;

describe('ChangeNotice', () => {
  afterEach(closeBrowser);

  async function openWith(
    path: string,
    ...changes: readonly Partial<DestinationChange>[]
  ): Promise<string> {
    const { api, merchant } = await signedInOwner();
    merchant.changes = changes.map((change, index) => ({
      id: String(index),
      action: 'change',
      family: 'eip155',
      network: 'eip155:8453',
      livemode: true,
      old: `eip155:8453:${OLD}`,
      new: `eip155:8453:${NEW}`,
      signed_by: 'eip155:8453:0x1',
      applied_at: new Date().toISOString(),
      ...change,
    }));
    openApp(api, path);
    await screen.findByRole('heading', { name: 'Payments' });
    return screen.getByRole('main').textContent;
  }

  it.each([
    ['add', { old: null }, `was added: ${NEW}`],
    ['change', {}, `was changed: ${OLD} -> ${NEW}`],
    ['retire', { new: null }, `was retired: ${OLD}`],
  ] as const)('tells on every page about an address after a %s', async (action, values, words) => {
    const page = await openWith('/payments', { action, ...values });

    expect(page).toContain(`Your live address for Base ${words}, signed by the owner wallet on`);
    expect(page).toContain('Not you? Your owner wallet is no longer safe.');
  });

  it('tells about every change of the last 7 days, and not about older ones', async () => {
    const page = await openWith(
      '/payments',
      { family: 'sui', network: 'sui:mainnet' },
      { family: 'solana', network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' },
      { applied_at: new Date(Date.now() - 8 * DAY_MS).toISOString() },
    );

    expect(page).toContain('Your live address for Sui was changed');
    expect(page).toContain('Your live address for Solana was changed');
    expect(page).not.toContain('Your live address for Base');
  });

  it('hides test changes in live mode, but always shows live changes in test mode', async () => {
    const livePage = await openWith('/payments', {
      network: 'eip155:84532',
      livemode: false,
      old: `eip155:84532:${OLD}`,
      new: `eip155:84532:${NEW}`,
    });
    expect(livePage).not.toContain('Destination address updated');

    const testPage = await openWith(
      '/test/payments',
      { network: 'eip155:8453', livemode: true },
      {
        network: 'eip155:84532',
        livemode: false,
        old: `eip155:84532:${OLD}`,
        new: `eip155:84532:${NEW}`,
      },
    );
    expect(testPage).toContain('Your live address for Base was changed');
    expect(testPage).toContain('Your test address for Base Sepolia was changed');
  });
});
