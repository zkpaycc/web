import { describe, expect, it, vi } from 'vitest';
import { readWalletBalances } from './wallet-balance.ts';

const SUI_OWNER = `0x${'11'.repeat(32)}`;
const SUI_USDC = `0x${'aa'.repeat(32)}::usdc::USDC`;
const NATIVE_ASSET = { caip19: 'sui:testnet/native', raw: null, decimals: 9 };
const TOKEN_ASSET = {
  caip19: `sui:testnet/coin:${SUI_USDC}`,
  raw: new TextEncoder().encode(SUI_USDC),
  decimals: 6,
};

function encodeCoinBcs(idHex: string, balance: bigint): string {
  const clean = idHex.replace(/^0x/, '');
  const bytes = new Uint8Array(40);
  for (let i = 0; i < 32; i += 1) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  new DataView(bytes.buffer).setBigUint64(32, balance, true);
  return Buffer.from(bytes).toString('base64');
}

function mockSuiGraphql(balances: { readonly native: bigint; readonly token?: bigint }): typeof fetch {
  return vi.fn<typeof fetch>((_url, init) => {
    const body = JSON.parse((init?.body as string | undefined) ?? '{}') as {
      readonly query: string;
      readonly variables?: { readonly coinType?: string; readonly type?: string };
    };
    if (body.query.includes('objects(')) {
      const isToken = body.variables?.type?.includes(SUI_USDC) === true;
      const amount = isToken ? (balances.token ?? 0n) : balances.native;
      return Promise.resolve(
        Response.json({
          data: {
            address: {
              objects: {
                pageInfo: { hasNextPage: false, endCursor: null },
                nodes:
                  amount > 0n
                    ? [
                        {
                          address: `0x${'22'.repeat(32)}`,
                          version: 1,
                          digest: '1'.repeat(32),
                          owner: { __typename: 'AddressOwner' },
                          contents: { bcs: encodeCoinBcs(`0x${'22'.repeat(32)}`, amount) },
                        },
                      ]
                    : [],
              },
            },
          },
        }),
      );
    }
    const isToken = body.variables?.coinType?.includes(SUI_USDC) === true;
    const total = isToken ? (balances.token ?? 0n) : balances.native;
    return Promise.resolve(
      Response.json({
        data: {
          address: {
            balance: {
              totalBalance: String(total),
              coinBalance: String(total),
              addressBalance: '0',
            },
          },
        },
      }),
    );
  });
}

describe('readWalletBalances on Sui', () => {
  it('reads native SUI balance via the adapter', async () => {
    const fetchFn = mockSuiGraphql({ native: 1_500_000_000n });

    const result = await readWalletBalances(
      { caip2: 'sui:testnet', assetRef: NATIVE_ASSET },
      SUI_OWNER,
      { 'sui:testnet': ['https://sui.example/graphql'] },
      fetchFn,
    );

    expect(result).toEqual({ native: 1_500_000_000n, token: 1_500_000_000n });
  });

  it('reads native gas and token balance together', async () => {
    const fetchFn = mockSuiGraphql({ native: 0n, token: 25_000_000n });

    const result = await readWalletBalances(
      { caip2: 'sui:testnet', assetRef: TOKEN_ASSET },
      SUI_OWNER,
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
        { caip2: 'sui:testnet', assetRef: TOKEN_ASSET },
        SUI_OWNER,
        { 'sui:testnet': ['https://sui.example/graphql'] },
        errorFetch,
      ),
    ).toBeUndefined();

    const emptyFetch = vi.fn(() => Promise.resolve(Response.json({ data: { address: null } })));
    expect(
      await readWalletBalances(
        { caip2: 'sui:testnet', assetRef: TOKEN_ASSET },
        SUI_OWNER,
        { 'sui:testnet': ['https://sui.example/graphql'] },
        emptyFetch,
      ),
    ).toBeUndefined();
  });
});
