import { getRpcUrlsForNetwork, type RpcOverrides } from '../rpc.ts';
import { fetchJson } from '../tx-readers.ts';

interface SolanaTokenAccountEntry {
  readonly account?: {
    readonly data?: {
      readonly parsed?: { readonly info?: { readonly tokenAmount?: { readonly amount?: string } } };
    };
  };
}

interface SolanaTokenAccountsResponse {
  readonly value?: readonly SolanaTokenAccountEntry[];
}

export interface WalletBalances {
  readonly token?: bigint | undefined;
  readonly native?: bigint | undefined;
}

function encodeBalanceOfCall(address: string): string {
  const clean = address.toLowerCase().replace(/^0x/, '').padStart(64, '0');
  return `0x70a08231${clean}`;
}

async function rpcPost<T>(
  url: string,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch,
): Promise<T | undefined> {
  const answer = await fetchJson<{ readonly result?: T; readonly error?: unknown }>(url, fetchFn, {
    method: 'POST',
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  return answer?.error === undefined ? answer?.result : undefined;
}

export async function readWalletBalances(
  caip2: string,
  walletAddress: string,
  tokenContract: string | undefined,
  overrides: RpcOverrides | undefined,
  fetchFn: typeof fetch,
): Promise<WalletBalances | undefined> {
  try {
    const [rpcUrl] = getRpcUrlsForNetwork(caip2, overrides);
    if (rpcUrl === undefined) return undefined;

    if (caip2.startsWith('eip155:')) {
      const [nativeHex, tokenHex] = await Promise.all([
        rpcPost<string>(rpcUrl, 'eth_getBalance', [walletAddress, 'latest'], fetchFn),
        tokenContract === undefined
          ? Promise.resolve(undefined)
          : rpcPost<string>(
              rpcUrl,
              'eth_call',
              [{ to: tokenContract, data: encodeBalanceOfCall(walletAddress) }, 'latest'],
              fetchFn,
            ),
      ]);
      const native = typeof nativeHex === 'string' && /^0x[0-9a-f]+$/i.test(nativeHex) ? BigInt(nativeHex) : undefined;
      const token =
        tokenContract === undefined
          ? native
          : typeof tokenHex === 'string' && /^0x[0-9a-f]+$/i.test(tokenHex)
            ? BigInt(tokenHex)
            : undefined;
      return { native, token };
    }

    if (caip2.startsWith('solana:')) {
      const nativeRes = await rpcPost<{ readonly value?: number | null }>(rpcUrl, 'getBalance', [walletAddress], fetchFn);
      const native = typeof nativeRes?.value === 'number' ? BigInt(nativeRes.value) : undefined;
      if (tokenContract === undefined) return { native, token: native };
      const tokenRes = await rpcPost<SolanaTokenAccountsResponse>(
        rpcUrl,
        'getTokenAccountsByOwner',
        [walletAddress, { mint: tokenContract }, { encoding: 'jsonParsed' }],
        fetchFn,
      );
      const entries = tokenRes?.value;
      const token =
        entries === undefined
          ? undefined
          : entries.reduce((sum, entry) => {
              const raw = entry.account?.data?.parsed?.info?.tokenAmount?.amount;
              return typeof raw === 'string' && /^\d+$/.test(raw) ? sum + BigInt(raw) : sum;
            }, 0n);
      return { native, token };
    }

    return undefined;
  } catch {
    return undefined;
  }
}
