import type { DecodedId, Deposit, VerifiedAnchor } from '@zkpay/core';
import type { Payment } from '@zkpay/sdk';
import { canLookUpAddress, isSameAddress, type AddressEvidence, type NetworkOpinion } from './address-evidence.ts';
import type { NetworkSource } from './network-sources.ts';
import type { PaymentTerms } from './terms.ts';

export type CrossCheck =
  | { readonly kind: 'checked' }
  | { readonly kind: 'computed_here' }
  | { readonly kind: 'unchecked'; readonly reason: 'unreachable' | 'not_deployed' };

export interface VerifiedPayment extends PaymentTerms {
  readonly anchor: VerifiedAnchor;
  readonly deposit: Deposit;
  readonly sources: readonly NetworkSource[];
  readonly crossCheck: CrossCheck;
  /** Nobody on the network answered when this page asked for the address. */
  readonly isNetworkSilent: boolean;
}

export type AddressStop =
  | { readonly kind: 'anchor_failed'; readonly decoded: DecodedId; readonly reason: string }
  | {
      readonly kind: 'mismatch';
      readonly decoded: DecodedId;
      readonly source: 'zkpay' | 'network';
      readonly hosts: readonly string[];
    };

export type AddressCheck =
  | { readonly kind: 'checking' }
  | { readonly kind: 'unreachable' }
  | { readonly kind: 'stopped'; readonly stop: AddressStop }
  | { readonly kind: 'ready'; readonly payment: VerifiedPayment };

/** Pending until zkpay has answered, undefined when it has no record of the payment. */
export type ZkpayRecord = Payment | 'pending' | undefined;

export type ZkpayOpinion = 'pending' | 'none' | 'agrees' | 'disagrees';

export function opinionOfZkpay(
  { adapter, digestHex }: PaymentTerms,
  evidence: AddressEvidence,
  record: ZkpayRecord,
): ZkpayOpinion {
  if (record === undefined) return 'none';
  if (record === 'pending' || evidence.kind !== 'derived') return 'pending';
  if (record.digest.toLowerCase() !== digestHex) return 'disagrees';
  try {
    return isSameAddress(adapter.parseAddress(record.deposit_address), evidence.deposit.raw) ? 'agrees' : 'disagrees';
  } catch {
    return 'disagrees';
  }
}

interface AddressQuestion {
  readonly terms: PaymentTerms;
  readonly sources: readonly NetworkSource[];
  readonly evidence: AddressEvidence;
  readonly opinion: ZkpayOpinion;
}

/** Everybody who answers has to name the same address, and one of them is enough to show it. */
export function judgeAddress({ terms, sources, evidence, opinion }: AddressQuestion): AddressCheck {
  const { decoded } = terms;
  if (evidence.kind === 'pending') return { kind: 'checking' };
  if (evidence.kind === 'silent') return { kind: 'unreachable' };
  if (evidence.kind === 'refused') {
    return { kind: 'stopped', stop: { kind: 'anchor_failed', decoded, reason: evidence.reason } };
  }

  const { anchor, deposit, network } = evidence;
  if (network.kind === 'disagrees') {
    return { kind: 'stopped', stop: { kind: 'mismatch', decoded, source: 'network', hosts: network.hosts } };
  }
  if (opinion === 'disagrees') {
    return { kind: 'stopped', stop: { kind: 'mismatch', decoded, source: 'zkpay', hosts: [] } };
  }

  const canLookUp = canLookUpAddress(terms);
  const crossCheck = crossCheckFrom(network, opinion, canLookUp);
  if (crossCheck === undefined) return { kind: 'checking' };
  const isNetworkSilent = canLookUp && network.kind === 'silent';
  return { kind: 'ready', payment: { ...terms, anchor, deposit, sources, crossCheck, isNetworkSilent } };
}

function crossCheckFrom(
  network: Exclude<NetworkOpinion, { readonly kind: 'disagrees' }>,
  opinion: Exclude<ZkpayOpinion, 'disagrees'>,
  canLookUp: boolean,
): CrossCheck | undefined {
  if (opinion === 'agrees') return { kind: 'checked' };
  if (network.kind === 'agrees') return { kind: canLookUp ? 'checked' : 'computed_here' };
  if (network.kind === 'pending' || opinion === 'pending') return undefined;
  if (!canLookUp) return { kind: 'computed_here' };
  return { kind: 'unchecked', reason: network.kind === 'not_deployed' ? 'not_deployed' : 'unreachable' };
}

/** Known before the check ends, because on some networks nobody but zkpay could confirm the address. */
export function isComputedHere(
  terms: PaymentTerms,
  payment: VerifiedPayment | undefined,
  apiBaseUrl: string | null,
): boolean {
  if (payment !== undefined) return payment.crossCheck.kind === 'computed_here';
  return !canLookUpAddress(terms) && !apiBaseUrl;
}
