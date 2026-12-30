import { describe, expect, it, vi } from 'vitest';
import { readWalletBalances } from './wallet-balance.ts';

const SUI_OWNER = `0x${'11'.repeat(32)}`;
const SUI_USDC = `0x${'aa'.repeat(32)}::usdc::USDC`;

describe('readWalletBalances on Sui', () => {
  it('reads native SUI balance over GraphQL', async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        Response.json({
          data: { address: { native: { totalBalance: '1500000000' } } },
        }),
      ),
    );

    const result = await readWalletBalances(
      'sui:testnet',
      SUI_OWNER,
      undefined,
      { 'sui:testnet': ['https://sui.example/graphql'] },
      fetchFn,
    );

    expect(result).toEqual({ native: 1_500_000_000n, token: 1_500_000_000n });
    const body = JSON.parse((fetchFn.mock.calls[0]?.[1]?.body as string | undefined) ?? '{}') as {
      readonly query: string;
    };
    expect(body.query).toContain('0x2::sui::SUI');
  });

  it('reads native gas and token balance together, treating null as zero', async () => {
    const fetchFn = vi.fn(() =>
      Promise.resolve(
        Response.json({
          data: { address: { native: null, token: { totalBalance: '25000000' } } },
        }),
      ),
    );

    const result = await readWalletBalances(
      'sui:testnet',
      SUI_OWNER,
      SUI_USDC,
      { 'sui:testnet': ['https://sui.example/graphql'] },
      fetchFn,
    );

    expect(result).toEqual({ native: 0n, token: 25_000_000n });
  });

  it('returns undefined on GraphQL errors or missing address data', async () => {
    const errorFetch = vi.fn(() =>
      Promise.resolve(Response.json({ errors: [{ message: 'rate limited' }], data: null })),
    );
    expect(
      await readWalletBalances(
        'sui:testnet',
        SUI_OWNER,
        SUI_USDC,
        { 'sui:testnet': ['https://sui.example/graphql'] },
        errorFetch,
      ),
    ).toBeUndefined();

    const emptyFetch = vi.fn(() => Promise.resolve(Response.json({ data: { address: null } })));
    expect(
      await readWalletBalances(
        'sui:testnet',
        SUI_OWNER,
        SUI_USDC,
        { 'sui:testnet': ['https://sui.example/graphql'] },
        emptyFetch,
      ),
    ).toBeUndefined();
  });
});
