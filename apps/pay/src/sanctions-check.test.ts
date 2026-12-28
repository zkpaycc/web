import { describe, expect, it, vi } from 'vitest';
import { SANCTIONS_CONTRACT, hasSanctionsList, isSanctioned } from './sanctions-check.ts';

const ADDRESS = '0x098B716B8Aaf21512996dC57EB0615e2383E2f96';
const YES = `0x${'1'.padStart(64, '0')}`;
const NO = `0x${'0'.repeat(64)}`;

function answering(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(() => Promise.resolve(Response.json(body, { status })));
}

function result(value: unknown) {
  return { jsonrpc: '2.0', id: 1, result: value };
}

describe('hasSanctionsList', () => {
  it.each([
    ['eip155:1', true],
    ['eip155:56', true],
    ['eip155:84532', true],
    ['solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', false],
    ['sui:mainnet', false],
    ['', false],
  ])('%s: %s', (caip2, expected) => {
    expect(hasSanctionsList(caip2)).toBe(expected);
  });
});

describe('isSanctioned', () => {
  it('asks the list on Ethereum about the address', async () => {
    const fetchFn = answering(result(YES));
    expect(await isSanctioned(ADDRESS, fetchFn)).toBe(true);

    const body = JSON.parse(fetchFn.mock.calls[0]?.[1]?.body as string) as {
      method: string;
      params: [{ to: string; data: string }, string];
    };
    expect(body.method).toBe('eth_call');
    expect(body.params[0]).toEqual({
      to: SANCTIONS_CONTRACT,
      data: `0xdf592f7d${'0'.repeat(24)}${ADDRESS.slice(2).toLowerCase()}`,
    });
  });

  it('is false for an address that is not listed', async () => {
    expect(await isSanctioned(ADDRESS, answering(result(NO)))).toBe(false);
  });

  it('asks the next node when the first one is down', async () => {
    const fetchFn = answering(result(YES));
    fetchFn.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await isSanctioned(ADDRESS, fetchFn)).toBe(true);
  });

  it.each([
    ['every node fails', answering(result(YES), 500)],
    ['every node returns an error', answering({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'x' } })],
    ['there is no contract to answer', answering(result('0x'))],
    ['the answer is not a yes or no', answering(result(`0x${'f'.repeat(64)}`))],
    ['the answer is not JSON', vi.fn<typeof fetch>(() => Promise.resolve(new Response('<html>')))],
    ['the network is down', vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch')))],
  ])('is false when %s', async (_name, fetchFn) => {
    expect(await isSanctioned(ADDRESS, fetchFn)).toBe(false);
  });

  it('gives up after two seconds across all nodes', async () => {
    vi.useFakeTimers();
    try {
      const hanging = vi.fn<typeof fetch>(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            const abort = () => {
              reject(new DOMException('Timed out', 'TimeoutError'));
            };
            if (init?.signal?.aborted === true) abort();
            init?.signal?.addEventListener('abort', abort);
          }),
      );
      const pending = isSanctioned(ADDRESS, hanging);
      await vi.advanceTimersByTimeAsync(2_000);
      expect(await pending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
