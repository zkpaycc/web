import type { Snapshot } from '@zkpay/registry';
import { mintId } from '@zkpay/sdk/mint';
import type { ApiClient } from '../api/client.ts';
import type { Payment } from '../api/types.ts';
import {
  checkPayment,
  differenceIn,
  isSameOpenPayment,
  readPaymentId,
  type PaymentTerms,
} from '../payments/payment-id.ts';
import type { PaymentReader } from '../payments/load-payments.ts';

export type LinkKind = 'single' | 'reusable' | 'per_customer';

export interface LinkRequest {
  readonly kind: LinkKind;
  readonly network: string;
  readonly asset: string;
  /** In the smallest unit. Without one the link takes any amount. */
  readonly amount: bigint | undefined;
  /** An address that the owner signed. */
  readonly destination: string;
  readonly referenceId: string | undefined;
}

/** A payment made in this browser. A second try sends the same one, so it can't become two. */
export interface MintedPayment {
  readonly terms: PaymentTerms;
  readonly digest: string;
}

export type Warnings = NonNullable<Payment['warnings']>;

export interface SharedPayment {
  readonly terms: PaymentTerms;
  readonly warnings: Warnings;
}

/** zkpay has saved something else than what was made here, so trying again can't help. */
export class MismatchError extends Error {}

export async function mintPayment(
  { network, asset, amount, destination }: LinkRequest,
  registry: Snapshot,
): Promise<MintedPayment> {
  const { id, digest } = await mintId(
    { network, asset, ...(amount === undefined ? {} : { amount }) },
    { destination, snapshot: registry },
  );
  return { terms: await readPaymentId(id, registry), digest };
}

/** Gives a payment to share: the one this customer already has, or the minted one once it is saved. */
export async function saveLink(
  reader: PaymentReader,
  request: LinkRequest,
  minted: MintedPayment,
): Promise<SharedPayment> {
  const known = await findCustomerPayment(reader, request, minted.terms);
  if (known !== undefined) return { terms: known, warnings: [] };
  return register(reader.client, request, minted);
}

async function findCustomerPayment(
  { client, destinations, registry }: PaymentReader,
  { network, asset, referenceId }: LinkRequest,
  wanted: PaymentTerms,
): Promise<PaymentTerms | undefined> {
  if (referenceId === undefined) return undefined;
  const { data } = await client.get('/v2/payments', {
    query: { reference_id: referenceId, network, asset, limit: 100 },
  });
  const checks = await Promise.all(
    data
      .filter(({ owner }) => owner?.reference_id === referenceId)
      .map((record) => checkPayment(record, destinations, registry)),
  );
  return checks
    .flatMap((check) => (check.status === 'mine' ? [check.terms] : []))
    .find((terms) => isSameOpenPayment(terms, wanted));
}

async function register(
  client: ApiClient,
  { kind, referenceId }: LinkRequest,
  { terms, digest }: MintedPayment,
): Promise<SharedPayment> {
  const record = await client.post('/v2/payments', {
    header: { 'Idempotency-Key': digest },
    body: {
      id: terms.id,
      deposit_address: terms.depositAddress,
      kind,
      ...(referenceId === undefined ? {} : { reference_id: referenceId }),
    },
  });
  const difference = differenceIn(record, terms) ?? differenceInReference(record, referenceId);
  if (difference !== undefined) {
    throw new MismatchError(`This link can't be shared. ${difference}`);
  }
  return { terms, warnings: record.warnings ?? [] };
}

function differenceInReference(
  { owner }: Payment,
  referenceId: string | undefined,
): string | undefined {
  const saved = owner?.reference_id ?? undefined;
  if (saved === referenceId) return undefined;
  return `The reference_id should be ${referenceId ?? 'empty'}, but zkpay has ${saved ?? 'none'}.`;
}
