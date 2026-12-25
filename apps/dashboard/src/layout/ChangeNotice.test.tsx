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

  async function openWith(...changes: readonly Partial<DestinationChange>[]): Promise<string> {
    const { api, merchant } = await signedInOwner();
    merchant.changes = changes.map((change, index) => ({
      id: String(index),
      action: 'change',
      family: 'eip155',
      old: `eip155:1:${OLD}`,
      new: `eip155:1:${NEW}`,
      signed_by: 'eip155:1:0x1',
      applied_at: new Date().toISOString(),
      ...change,
    }));
    openApp(api, '/payments');
    await screen.findByRole('heading', { name: 'Payments' });
    return screen.getByRole('main').textContent;
  }

  it.each([
    ['add', { old: null }, `was added: ${NEW}`],
    ['change', {}, `was changed: ${OLD} -> ${NEW}`],
    ['retire', { new: null }, `was retired: ${OLD}`],
  ] as const)('tells on every page about an address after a %s', async (action, values, words) => {
    const page = await openWith({ action, ...values });

    expect(page).toContain(`Your address for EVM ${words}, signed by the owner wallet on`);
    expect(page).toContain('Not you? Your owner wallet is no longer safe.');
  });

  it('tells about every change of the last 7 days, and not about older ones', async () => {
    const page = await openWith(
      { family: 'sui' },
      { family: 'solana' },
      { applied_at: new Date(Date.now() - 8 * DAY_MS).toISOString() },
    );

    expect(page).toContain('Your address for Sui was changed');
    expect(page).toContain('Your address for Solana was changed');
    expect(page).not.toContain('Your address for EVM');
  });
});
