import type { Snapshot } from '@zkpay/registry';
import { mintId } from '@zkpay/sdk/mint';
import type { ApiClient } from '../api/client.ts';
import type { Payment } from '../api/types.ts';
import {
  checkPayment,
  differenceIn,
  readPaymentId,
  type PaymentTerms,
} from '../payments/payment-id.ts';
import type { PaymentReader } from '../payments/load-payments.ts';

export type LinkKind = 'single' | 'per_customer';
export type ReturnOnOption = 'detected' | 'confirmed';

export interface LinkRequest {
  readonly kind: LinkKind;
  readonly network: string;
  readonly asset: string;
  /** In the smallest unit. Without one the link takes any amount. */
  readonly amount: bigint | undefined;
  readonly destination: string;
  readonly referenceId: string | undefined;
  readonly redirectUrl?: string | undefined;
  readonly cancelUrl?: string | undefined;
  readonly quoteExpiry?: number | undefined;
  readonly returnOn?: ReturnOnOption | undefined;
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
  { network, asset, amount, destination, quoteExpiry }: LinkRequest,
  registry: Snapshot,
): Promise<MintedPayment> {
  const { id, digest } = await mintId(
    {
      network,
      asset,
      ...(amount === undefined ? {} : { amount }),
      ...(quoteExpiry === undefined ? {} : { quoteExpiry }),
    },
    { destination, snapshot: registry },
  );
  return { terms: await readPaymentId(id, registry), digest };
}

export async function saveLink(
  reader: PaymentReader,
  request: LinkRequest,
  minted: MintedPayment,
): Promise<SharedPayment> {
  const reuseChannel = request.kind === 'per_customer' && request.referenceId !== undefined;
  if (reuseChannel) {
    const record = await reader.client.post('/v2/payments', {
      header: { 'Idempotency-Key': minted.digest },
      body: {
        network: request.network,
        asset: request.asset,
        destination: request.destination,
        kind: request.kind,
        reuse_channel: true,
        reference_id: request.referenceId,
        ...(request.redirectUrl === undefined ? {} : { redirect_url: request.redirectUrl }),
        ...(request.cancelUrl === undefined ? {} : { cancel_url: request.cancelUrl }),
      },
    });
    const checked = await checkPayment(record, reader.destinations, reader.registry);
    if (checked.status !== 'mine') {
      throw new MismatchError(`This payment channel can't be shared. ${checked.reason}`);
    }
    if (checked.terms.network !== request.network || checked.terms.asset !== request.asset) {
      throw new MismatchError(
        `This payment channel can't be shared. Expected ${request.asset} on ${request.network}.`,
      );
    }
    const refDiff = differenceInReference(record, request.referenceId);
    if (refDiff !== undefined) {
      throw new MismatchError(`This payment channel can't be shared. ${refDiff}`);
    }
    return { terms: checked.terms, warnings: record.warnings ?? [] };
  }
  return register(reader.client, request, minted);
}

async function register(
  client: ApiClient,
  { kind, referenceId, redirectUrl, cancelUrl, returnOn }: LinkRequest,
  { terms, digest }: MintedPayment,
): Promise<SharedPayment> {
  const record = await client.post('/v2/payments', {
    header: { 'Idempotency-Key': digest },
    body: {
      id: terms.id,
      deposit_address: terms.depositAddress,
      kind,
      ...(referenceId === undefined ? {} : { reference_id: referenceId }),
      ...(redirectUrl === undefined ? {} : { redirect_url: redirectUrl }),
      ...(cancelUrl === undefined ? {} : { cancel_url: cancelUrl }),
      ...(returnOn === undefined ? {} : { return_on: returnOn }),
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
