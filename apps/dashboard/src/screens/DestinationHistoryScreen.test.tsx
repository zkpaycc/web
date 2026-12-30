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
        network: 'eip155:1',
        livemode: true,
        old: `eip155:1:${OLD}`,
        new: `eip155:1:${NEW}`,
        signed_by: signedBy,
        applied_at: '2026-01-02T10:00:00Z',
      },
      {
        id: 'change-2',
        action: 'add',
        family: 'eip155',
        network: 'eip155:84532',
        livemode: false,
        old: null,
        new: `eip155:84532:${NEW}`,
        signed_by: signedBy,
        applied_at: '2026-01-03T10:00:00Z',
      },
    ];
    openApp(api, '/settings/destinations/history');
    await screen.findByRole('heading', { name: 'Destination history' });

    const rows = rowsOf('Changes of your addresses, the newest first');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.slice(1)).toEqual([
      'Changed',
      'Ethereum',
      OLD,
      NEW,
      owner.address,
    ]);
    click('Download it (CSV)');

    expect(files[0]?.name).toBe('zkpay-destination-history.csv');
    expect(await files[0]?.content.text()).toBe(
      '"id","action","family","network","livemode","old","new","signed_by","applied_at"\n' +
        `"change-1","change","eip155","eip155:1","true","eip155:1:${OLD}","eip155:1:${NEW}","${signedBy}","2026-01-02T10:00:00Z"\n`,
    );
  });
});
