import { numberToBytes } from 'viem';

export interface SweptRecord {
  /** Without a mint it is SOL. */
  readonly mint?: Uint8Array;
  readonly digest: Uint8Array;
  readonly destination: Uint8Array;
  readonly merchantAmount: bigint;
  readonly fee: bigint;
}

const PAID_TO_TREASURY = 0;

export function toBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function u64(amount: bigint): Uint8Array {
  return numberToBytes(amount, { size: 8 }).reverse();
}

/** What the logs of a transaction hold when the program has paid the merchant and the treasury. */
export function sweptLogs(
  programId: string,
  { mint = new Uint8Array(32), digest, destination, merchantAmount, fee }: SweptRecord,
): readonly string[] {
  const version = Uint8Array.of(1);
  const amounts = [u64(merchantAmount), u64(fee), Uint8Array.of(PAID_TO_TREASURY)];
  const record = [new TextEncoder().encode('zkpay.swept'), version, mint, digest, destination, ...amounts];
  return [
    `Program ${programId} invoke [1]`,
    `Program data: ${record.map(toBase64).join(' ')}`,
    `Program ${programId} success`,
  ];
}
