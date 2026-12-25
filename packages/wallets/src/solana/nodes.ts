import { decodeBase64, encodeBase64 } from './base64.ts';
import { isTokenProgram } from './instructions.ts';

export const CLASSIC_SPL_ATA_SIZE = 165 as const;
export const TOKEN_2022_MIN_ATA_SIZE = 170 as const;

const MINT_SIZE = 82;
const DECIMALS_OFFSET = 44;
const IS_INITIALIZED_OFFSET = 45;
/** An account of Token-2022 with extensions is filled up to here, whatever it is, and says it in the next byte. */
const ACCOUNT_TYPE_OFFSET = 165;
const MINT_ACCOUNT_TYPE = 1;

interface JsonRpcResponse<T> {
  readonly result?: T;
  readonly error?: { readonly code: number; readonly message: string };
}

async function solanaRpcPost<T>(
  rpcUrl: string,
  method: string,
  params: readonly unknown[],
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<T> {
  const res = await fetchFn(rpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) {
    throw new Error(`Solana RPC HTTP ${String(res.status)}`);
  }
  const body = (await res.json()) as JsonRpcResponse<T>;
  if (body.error !== undefined) {
    throw new Error(`Solana RPC ${String(body.error.code)}: ${body.error.message}`);
  }
  if (!('result' in body) || body.result === undefined) {
    throw new Error('Solana RPC response missing result');
  }
  return body.result;
}

export async function fetchSolanaMinimumRent(
  rpcUrl: string,
  dataSizeBytes: number,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<bigint> {
  const lamports = await solanaRpcPost<number | string>(
    rpcUrl,
    'getMinimumBalanceForRentExemption',
    [dataSizeBytes],
    fetchFn,
  );
  return BigInt(lamports);
}

export async function fetchSolanaAccountExists(
  rpcUrl: string,
  accountAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<boolean> {
  const result = await solanaRpcPost<{ readonly value: unknown }>(
    rpcUrl,
    'getAccountInfo',
    [accountAddress, { encoding: 'base64', commitment: 'confirmed' }],
    fetchFn,
  );
  return result.value !== null && result.value !== undefined;
}

export async function fetchSolanaMintInfo(
  rpcUrl: string,
  mintAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<{ readonly decimals: number; readonly tokenProgramId: string }> {
  const { value } = await solanaRpcPost<{
    readonly value: { readonly owner: string; readonly data: readonly [string, string] } | null;
  }>(rpcUrl, 'getAccountInfo', [mintAddress, { encoding: 'base64', commitment: 'confirmed' }], fetchFn);
  const data = decodeBase64(value?.data[0] ?? '');
  const decimals = data[DECIMALS_OFFSET];
  if (value === null || decimals === undefined || !isTokenProgram(value.owner) || !isMint(data)) {
    throw new Error(`There is no token at the address ${mintAddress}`);
  }
  return { decimals, tokenProgramId: value.owner };
}

function isMint(data: Uint8Array): boolean {
  const hasFormOfMint = data.length === MINT_SIZE || data[ACCOUNT_TYPE_OFFSET] === MINT_ACCOUNT_TYPE;
  return hasFormOfMint && data[IS_INITIALIZED_OFFSET] === 1;
}

export async function fetchSolanaLatestBlockhash(
  rpcUrl: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<{ readonly blockhash: string; readonly lastValidBlockHeight: bigint }> {
  const result = await solanaRpcPost<{
    readonly value: { readonly blockhash: string; readonly lastValidBlockHeight: number | string };
  }>(rpcUrl, 'getLatestBlockhash', [{ commitment: 'confirmed' }], fetchFn);
  return {
    blockhash: result.value.blockhash,
    lastValidBlockHeight: BigInt(result.value.lastValidBlockHeight),
  };
}

export async function broadcastSignedSolanaTransaction(
  rpcUrl: string,
  signedTxBytes: Uint8Array,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<string> {
  return await solanaRpcPost<string>(
    rpcUrl,
    'sendTransaction',
    [encodeBase64(signedTxBytes), { encoding: 'base64', skipPreflight: false, maxRetries: 0 }],
    fetchFn,
  );
}
