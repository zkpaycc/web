import { decodeBase64 } from './base64.ts';
import { isTokenProgram } from './instructions.ts';
import { askSolanaNode } from './nodes.ts';

export const CLASSIC_SPL_ATA_SIZE = 165 as const;
export const TOKEN_2022_MIN_ATA_SIZE = 170 as const;

const MINT_SIZE = 82;
const DECIMALS_OFFSET = 44;
const IS_INITIALIZED_OFFSET = 45;
/** Token-2022 pads a mint with extensions to the size of a token account. The next byte tells them apart. */
const ACCOUNT_TYPE_OFFSET = 165;
const MINT_ACCOUNT_TYPE = 1;

export async function fetchSolanaMinimumRent(
  rpcUrl: string,
  dataSizeBytes: number,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<bigint> {
  const lamports = await askSolanaNode<number>({ rpcUrl, fetchFn }, 'getMinimumBalanceForRentExemption', [
    dataSizeBytes,
  ]);
  return BigInt(lamports);
}

export async function fetchSolanaAccountExists(
  rpcUrl: string,
  accountAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<boolean> {
  return (await fetchAccount(rpcUrl, accountAddress, fetchFn)) !== null;
}

export async function fetchSolanaMintInfo(
  rpcUrl: string,
  mintAddress: string,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<{ readonly decimals: number; readonly tokenProgramId: string }> {
  const account = await fetchAccount(rpcUrl, mintAddress, fetchFn);
  const data = decodeBase64(account?.data[0] ?? '');
  const decimals = data[DECIMALS_OFFSET];
  if (account === null || decimals === undefined || !isTokenProgram(account.owner) || !isMint(data)) {
    throw new Error(`There is no token at the address ${mintAddress}`);
  }
  return { decimals, tokenProgramId: account.owner };
}

interface SolanaAccount {
  readonly owner: string;
  readonly data: readonly [content: string, encoding: 'base64'];
}

async function fetchAccount(
  rpcUrl: string,
  address: string,
  fetchFn: typeof fetch,
): Promise<SolanaAccount | null> {
  const { value } = await askSolanaNode<{ readonly value: SolanaAccount | null }>(
    { rpcUrl, fetchFn },
    'getAccountInfo',
    [address, { encoding: 'base64', commitment: 'confirmed' }],
  );
  return value;
}

function isMint(data: Uint8Array): boolean {
  const hasFormOfMint = data.length === MINT_SIZE || data[ACCOUNT_TYPE_OFFSET] === MINT_ACCOUNT_TYPE;
  return hasFormOfMint && data[IS_INITIALIZED_OFFSET] === 1;
}
