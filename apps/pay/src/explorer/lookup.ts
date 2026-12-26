import { encodeId, parse, type Candidate, type IdErrorCode } from '@zkpay/core';
import { parsePayLocation } from '../router.ts';
import { classifyTxHash } from '../tx-lookup.ts';

type RefusalReason = 'orderLink' | 'refOnly' | 'mixedCase' | 'tooLong' | 'damaged' | 'notRecognised';

export type LookupTarget =
  | { readonly kind: 'open'; readonly path: string }
  | {
      readonly kind: 'transaction';
      readonly hash: string;
      readonly addressPath: string | undefined;
      readonly isRatherAnAddress: boolean;
    }
  | { readonly kind: 'wallet_request'; readonly address: string }
  | { readonly kind: 'refused'; readonly reason: RefusalReason };

const PARSE_REFUSALS: Readonly<Partial<Record<IdErrorCode, RefusalReason>>> = {
  ID_TEXT_CASE: 'mixedCase',
  PARSE_INPUT_TOO_LONG: 'tooLong',
};

function isOrderLink(text: string): boolean {
  if (!URL.canParse(text)) return false;
  const { pathname, hash } = new URL(text);
  return parsePayLocation(pathname, hash).route.kind === 'unsupported_order';
}

function refuse(reason: RefusalReason): LookupTarget {
  return { kind: 'refused', reason };
}

function chooseCandidate(candidates: readonly Candidate[]): LookupTarget {
  const address = candidates.find((candidate) => candidate.kind === 'address');
  const addressPath = address && `/x/addr/${address.family}/${encodeURIComponent(address.address)}`;

  const transaction = candidates.find((candidate) => candidate.kind === 'txHash');
  const family = transaction && classifyTxHash(transaction.hash);
  if (transaction !== undefined && (addressPath === undefined || family !== null)) {
    // Sui digests and Solana addresses look the same, and the address is the likelier of the two.
    return { kind: 'transaction', hash: transaction.hash, addressPath, isRatherAnAddress: family === 'sui' };
  }
  if (addressPath !== undefined) return { kind: 'open', path: addressPath };

  const request = candidates.find((candidate) => candidate.kind === 'chainRequest');
  if (request !== undefined) return { kind: 'wallet_request', address: request.address };
  return refuse('refOnly');
}

export function readLookup(input: string): LookupTarget | undefined {
  const text = input.trim();
  if (text === '') return undefined;
  if (isOrderLink(text)) return refuse('orderLink');

  const parsed = parse(text);
  switch (parsed.kind) {
    case 'id':
      return { kind: 'open', path: `/x/${encodeId(parsed.id.fields)}` };
    case 'candidates':
      return chooseCandidate(parsed.items);
    case 'error':
      return refuse(PARSE_REFUSALS[parsed.error.code] ?? 'damaged');
    default:
      return refuse('notRecognised');
  }
}
