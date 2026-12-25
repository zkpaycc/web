import { decodeId, toCaip19, toCaip2 } from '@zkpay/core';
import { createRegistryClient, type Network, type Snapshot } from '@zkpay/registry';
import { anchorFromRegistry } from '@zkpay/sdk/mint';
import { addressOf } from '../accounts.ts';
import type { Destination, Payment } from '../api/types.ts';
import { ADAPTERS, isFamily, isSameAddress, type Family } from '../families.ts';
import { findNetwork, isSameAsset } from './registry.ts';

export interface PaymentTerms {
  readonly id: string;
  readonly family: Family;
  readonly network: string;
  readonly asset: string;
  readonly amount: bigint | undefined;
  readonly destination: string;
  readonly depositAddress: string;
}

/**
 * What the id itself says, and the address that follows from it and from zkpay's contract on that
 * network. Nothing here comes from the API. Throws when the id names a contract that isn't zkpay's.
 */
export async function readPaymentId(id: string, registry: Snapshot): Promise<PaymentTerms> {
  const decoded = decodeId(id);
  const { familyName: family, terms, fields } = decoded;
  const suiNetworks = createRegistryClient(registry).getSuiNetworkRefMap();
  const network = toCaip2(fields.family, fields.networkRef, suiNetworks);
  const asset = toCaip19(fields.family, fields.networkRef, terms.asset, suiNetworks);
  const adapter = family === undefined ? undefined : ADAPTERS.getByFamily(family);
  if (
    family === undefined ||
    !isFamily(family) ||
    adapter === undefined ||
    network === undefined ||
    asset === undefined
  ) {
    throw new Error("This page doesn't know the network of this payment.");
  }
  const anchor = anchorFromRegistry(registry, family, fields.scheme, network);
  const { address: depositAddress } = await adapter.deriveDeposit(decoded, anchor);
  return {
    id,
    family,
    network,
    asset,
    amount: terms.amount,
    destination: adapter.formatAddress(fields.destination, fields.networkRef),
    depositAddress,
  };
}

/** The network that an id names, if this page knows it. */
export function networkOf(id: string, registry: Snapshot): Network | undefined {
  const { family, networkRef } = decodeId(id).fields;
  const suiNetworks = createRegistryClient(registry).getSuiNetworkRefMap();
  const caip2 = toCaip2(family, networkRef, suiNetworks);
  return caip2 === undefined ? undefined : findNetwork(registry, caip2);
}

/** The first field where a record from the API says something else than its id, with both values. */
export function differenceIn(record: Payment, terms: PaymentTerms): string | undefined {
  const { family } = terms;
  const checks: readonly (readonly [string, string, string, boolean])[] = [
    ['id', terms.id, record.id, terms.id === record.id],
    ['network', terms.network, record.network, terms.network === record.network],
    ['asset', terms.asset, record.asset, isSameAsset(terms.asset, record.asset)],
    ['amount', amountOf(terms), record.amount ?? 'any', amountOf(terms) === (record.amount ?? 'any')],
    [
      'destination',
      terms.destination,
      record.destination,
      isSameAddress(family, terms.destination, addressOf(record.destination)),
    ],
    [
      'deposit_address',
      terms.depositAddress,
      record.deposit_address,
      isSameAddress(family, terms.depositAddress, record.deposit_address),
    ],
  ];
  const different = checks.find(([, , , isSame]) => !isSame);
  if (different === undefined) return undefined;
  const [field, expected, received] = different;
  return `The ${field} should be ${expected}, but zkpay has ${received}.`;
}

function amountOf({ amount }: PaymentTerms): string {
  return amount === undefined ? 'any' : String(amount);
}

export function isMine(
  { family, destination }: PaymentTerms,
  destinations: readonly Destination[],
): boolean {
  return destinations.some(
    (mine) =>
      mine.family === family && isSameAddress(family, addressOf(mine.destination), destination),
  );
}

export type PaymentCheck =
  | { readonly status: 'mine'; readonly terms: PaymentTerms }
  | { readonly status: 'refused'; readonly reason: string };

/** Whether a record can be shown as a payment to this merchant, judged by its id alone. */
export async function checkPayment(
  record: Payment,
  destinations: readonly Destination[],
  registry: Snapshot,
): Promise<PaymentCheck> {
  try {
    const terms = await readPaymentId(record.id, registry);
    if (!isMine(terms, destinations)) {
      return { status: 'refused', reason: `Not your address: it pays ${terms.destination}.` };
    }
    const difference = differenceIn(record, terms);
    return difference === undefined
      ? { status: 'mine', terms }
      : { status: 'refused', reason: difference };
  } catch (error) {
    const reason = error instanceof Error ? error.message : 'It could not be read.';
    return { status: 'refused', reason };
  }
}

/** Whether both ids take any amount of the same asset to the same address. */
export function isSameOpenPayment(one: PaymentTerms, other: PaymentTerms): boolean {
  return (
    one.network === other.network &&
    one.asset === other.asset &&
    one.destination === other.destination &&
    one.amount === undefined &&
    other.amount === undefined
  );
}
