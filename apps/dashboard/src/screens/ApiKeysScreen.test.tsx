// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ApiKey } from '../api/types.ts';
import {
  closeBrowser,
  openApp,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { click, confirm, fill, rowsOf, signShownText } from '../../test/page.ts';

const TABLE = 'Your API keys, the newest first';

const KEY: ApiKey = {
  id: 'key-1',
  name: 'Shop server',
  prefix: 'abcd1234',
  scopes: ['payments:read', 'payments:write'],
  test_mode: true,
  created_at: '2026-12-10T10:00:00Z',
  last_used_at: null,
  revoked_at: null,
};

describe('ApiKeysScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
    world.merchant.apiKeys = [KEY, { ...KEY, id: 'key-2', name: 'Till', test_mode: false }];
  });

  afterEach(closeBrowser);

  async function open(path = '/test/developers/keys'): Promise<void> {
    openApp(world.api, path);
    await screen.findByRole('table', { name: TABLE });
  }

  const savedKey = () => world.api.callsTo('POST', '/v2/api-keys')[0]?.body;

  it.each([
    ['test', '/test/developers/keys', ['Shop server', 'zk_test_abcd1234']],
    ['live', '/developers/keys', ['Till', 'zk_live_abcd1234']],
  ])('lists only the keys of %s mode', async (_, path, first) => {
    await open(path);

    expect(rowsOf(TABLE).map((row) => row.slice(0, 2))).toEqual([first]);
  });

  it('creates a key of the mode that is on, with the scopes that were chosen', async () => {
    await open();
    fill('Name', ' Reporting ');
    fill('What it can do', 'Only read payments');
    click('Create a test key with one signature');

    const text = await signShownText();

    await screen.findByText(/^ZKPAY_API_KEY=zk_test_/);
    expect(text).toContain('Key name: Reporting\nScopes: payments:read\nMode: test');
    expect(savedKey()).toMatchObject({
      name: 'Reporting',
      scopes: ['payments:read'],
      test_mode: true,
    });
    expect(rowsOf(TABLE)[0]?.[0]).toBe('Reporting');
  });

  it('shows a key in the list when the answer with its secret was lost', async () => {
    await open();
    click('Create a test key with one signature');
    world.api.replyNext('POST', '/v2/api-keys', async (call, answer) => {
      await answer(call);
      return 'lost' as const;
    });
    await signShownText();

    await screen.findByText(/^No answer from zkpay/);
    expect(rowsOf(TABLE).map(([name]) => name)).toEqual(['Backend server', 'Shop server']);
  });

  it('revokes a key only after a question', async () => {
    await open();
    click('Revoke');
    expect(world.api.callsTo('DELETE', '/v2/api-keys/key-1')).toEqual([]);

    confirm('Revoke "Shop server"?', 'Revoke it');

    await waitFor(() => {
      expect(rowsOf(TABLE)[0]?.at(-1)).toBe('Revoked');
    });
    expect(world.api.callsTo('DELETE', '/v2/api-keys/key-1')).toHaveLength(1);
  });

  it('says so when a key was not revoked', async () => {
    await open();
    world.api.failNext('DELETE', '/v2/api-keys/key-1', 'lost');
    click('Revoke');

    confirm('Revoke "Shop server"?', 'Revoke it');

    expect(await screen.findByText(/^No answer from zkpay/)).toBeDefined();
    expect(rowsOf(TABLE)[0]?.at(-1)).toContain('Active');
  });
});

describe('ApiKeysScreen for staff', () => {
  afterEach(closeBrowser);

  it('shows the keys, with nothing to create or revoke', async () => {
    const { api, merchant } = await signedInStaff();
    merchant.apiKeys = [KEY];
    openApp(api, '/test/developers/keys');

    await screen.findByRole('table', { name: TABLE });
    expect(rowsOf(TABLE)).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Create|Revoke/ })).toBeNull();
  });
});
