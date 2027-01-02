import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { API_URL, FakeApi } from '../../test/fake-api.ts';
import { paymentWith } from '../../test/payments.ts';
import { ApiClient } from '../api/client.ts';
import { loadKitRows, type KitSource } from './load-payments.ts';

const NOW = new Date('2026-12-20T10:00:00Z');

describe('loadKitRows', () => {
  let api: FakeApi;
  let source: KitSource;

  beforeEach(async () => {
    api = new FakeApi('https://app.example.com');
    const owner = { family: 'eip155', address: '0x90F79bf6EB2c4f870365E785982E1f101E93b906' };
    const payment = await paymentWith();
    const createdAt = (days: number): string =>
      new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000 - 1).toISOString();
    api.addMerchant({
      owner,
      payments: [
        ...Array.from({ length: 150 }, (_, days) => ({
          ...payment,
          ref: `day-${String(days)}`,
          created_at: createdAt(days),
        })),
        { ...payment, ref: 'live', livemode: true, created_at: createdAt(3) },
      ],
    });
    vi.stubGlobal('fetch', api.fetch);
    source = {
      client: new ApiClient({ baseUrl: API_URL, token: api.signIn(owner) }),
      since: '2026-07-01T00:00:00Z',
      livemode: false,
    };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads every payment of the mode since the account was created, the oldest first', async () => {
    const rows = await loadKitRows(source, NOW);

    expect(rows.map(({ ref }) => ref)).toEqual(
      Array.from({ length: 150 }, (_, index) => `day-${String(149 - index)}`),
    );
  });

  it('asks for slices that follow each other without a gap', async () => {
    await loadKitRows({ ...source, since: '2024-07-01T00:00:00Z' }, NOW);

    const slices = api.callsTo('GET', '/v2/exports').map(({ query }) => query);
    expect(slices).toHaveLength(3);
    expect(slices[0]?.['created_from']).toBe('2024-07-01T00:00:00.000Z');
    expect(slices.at(-1)?.['created_to']).toBe(NOW.toISOString());
    expect(slices.slice(1).map(({ created_from }) => created_from)).toEqual(
      slices.slice(0, -1).map(({ created_to }) => created_to),
    );
  });

  it('gives no part of the list when one slice can not be read', async () => {
    await loadKitRows(source, NOW);
    api.failNext('GET', '/v2/exports', { status: 503 });

    await expect(loadKitRows(source, NOW)).rejects.toThrow('error 503');
  });
});
