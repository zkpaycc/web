import { computeSolanaFee } from '@zkpay/sdk/solana';

export interface Split {
  readonly recipient: bigint;
  readonly fee: bigint;
}

/**
 * Half a percent to zkpay, rounded up, and the rest to the recipient, as the contracts of every network count
 * it. An amount that is too small to split stays where it is.
 */
export function splitOf(amount: bigint): Split | undefined {
  if (amount <= 1n) return undefined;
  const { merchant, fee } = computeSolanaFee(amount);
  return { recipient: merchant, fee };
}
