import type { AnyFamilyAdapter, DestinationCheck } from '@zkpay/core';
import { firstAnswer, type NetworkSource } from './network-sources.ts';

export type TriedDestination = Exclude<DestinationCheck, { readonly status: 'unchecked' }>;

export interface Recipient {
  readonly adapter: AnyFamilyAdapter;
  readonly destination: Uint8Array;
  readonly networkRef: Uint8Array;
}

/** Whether the recipient can take money at all. Undefined when no source could try it. */
export async function checkDestination(
  { adapter, destination, networkRef }: Recipient,
  sources: readonly NetworkSource[],
): Promise<TriedDestination | undefined> {
  const reading = await firstAnswer(sources, async ({ reader }) => {
    const check = await adapter.checkDestination(destination, networkRef, reader);
    if (check.status === 'unchecked') throw new Error(`The recipient could not be tried: ${check.reason}`);
    return check;
  });
  return reading?.answer;
}
