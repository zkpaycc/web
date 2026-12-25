// @vitest-environment jsdom
import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { savedFiles } from '../../test/downloads.ts';
import { closeBrowser, openApp, signedInOwner } from '../../test/open-app.tsx';
import { click, rowsOf } from '../../test/page.ts';

const OLD = '0x90F79bf6EB2c4f870365E785982E1f101E93b906';
const NEW = '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65';

describe('DestinationHistoryScreen', () => {
  afterEach(closeBrowser);

  it('lists every change, and saves the same as a file', async () => {
    const files = savedFiles();
    const { api, merchant, owner } = await signedInOwner();
    const signedBy = `eip155:1:${owner.address}`;
    merchant.changes = [
      {
        id: 'change-1',
        action: 'change',
        family: 'eip155',
        old: `eip155:1:${OLD}`,
        new: `eip155:1:${NEW}`,
        signed_by: signedBy,
        applied_at: '2026-01-02T10:00:00Z',
      },
    ];
    openApp(api, '/settings/destinations/history');
    await screen.findByRole('heading', { name: 'Destination history' });

    expect(rowsOf('Changes of your addresses, the newest first')[0]?.slice(1)).toEqual([
      'Changed',
      'EVM',
      OLD,
      NEW,
      owner.address,
    ]);
    click('Download it (CSV)');

    expect(files[0]?.name).toBe('zkpay-destination-history.csv');
    expect(await files[0]?.content.text()).toBe(
      '"id","action","family","old","new","signed_by","applied_at"\n' +
        `"change-1","change","eip155","eip155:1:${OLD}","eip155:1:${NEW}","${signedBy}","2026-01-02T10:00:00Z"\n`,
    );
  });
});
