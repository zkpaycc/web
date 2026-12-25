import type { Destination } from '../api/types.ts';
import { checkOwnerProof, type OwnerProof, type Reader } from './owner-proof.ts';

export interface CheckedDestination {
  readonly destination: Destination;
  readonly proof: OwnerProof;
}

/** The addresses that new payments can pay, each with what stands behind it. */
export function checkActive(
  destinations: readonly Destination[],
  reader: Reader,
): Promise<readonly CheckedDestination[]> {
  return Promise.all(
    destinations
      .filter(({ status }) => status === 'active')
      .map(async (destination) => ({
        destination,
        proof: await checkOwnerProof(destination, reader),
      })),
  );
}
