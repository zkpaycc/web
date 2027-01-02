import { decodeId, toCaip2 } from '@zkpay/core';
import { createRegistryClient, type Network, type Snapshot } from '@zkpay/registry';
import { inspectPaymentId } from '@zkpay/sdk';
import { addressOf } from '../accounts.ts';
import type { Destination, Payment } from '../api/types.ts';
import { isFamily, isSameAddress, type Family } from '../families.ts';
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

export async function readPaymentId(id: string, registry: Snapshot): Promise<PaymentTerms> {
  const inspected = await inspectPaymentId(id, { snapshot: registry });
  if (!isFamily(inspected.family) || inspected.asset === undefined) {
    throw new Error("This page doesn't know the network of this payment.");
  }
  return {
    id,
    family: inspected.family,
    network: inspected.network.caip2,
    asset: inspected.asset.caip19,
    amount: inspected.amount,
    destination: addressOf(inspected.destination),
    depositAddress: inspected.deposit.address,
  };
}

export function networkOf(id: string, registry: Snapshot): Network | undefined {
  const { family, networkRef } = decodeId(id).fields;
  const caip2 = toCaip2(family, networkRef, createRegistryClient(registry).getNetworkRefMap());
  return caip2 === undefined ? undefined : findNetwork(registry, caip2);
}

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
  { family, network, destination }: PaymentTerms,
  destinations: readonly Destination[],
): boolean {
  return destinations.some(
    (mine) =>
      mine.network === network && isSameAddress(family, addressOf(mine.destination), destination),
  );
}

export type PaymentCheck =
  | { readonly status: 'mine'; readonly terms: PaymentTerms }
  | { readonly status: 'refused'; readonly reason: string };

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
