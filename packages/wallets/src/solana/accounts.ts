import { askSolanaNode } from './nodes.ts';

export const CLASSIC_SPL_ATA_SIZE = 165 as const;
export const TOKEN_2022_MIN_ATA_SIZE = 170 as const;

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
