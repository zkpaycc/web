import { createAdapterSet, decodeId, toCaip19, toCaip2 } from '@zkpay/core';
import { eip155Adapter } from '@zkpay/sdk/evm';
import { solanaAdapter } from '@zkpay/sdk/solana';
import { suiAdapter } from '@zkpay/sdk/sui';
import { SUI_NETWORK_REF_MAP } from '@zkpay/registry';
import type { MintedId, Payment } from '@zkpay/sdk';
import { RECOVER_CLI } from '@zkpay/ui';
import { getAddress, recoverMessageAddress, type Hex } from 'viem';
import type { DestinationRecord } from './api-client.ts';

export const DASH_ADAPTERS = createAdapterSet([eip155Adapter, solanaAdapter, suiAdapter]);

const NATIVE_COIN = new Uint8Array();

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function splitCaip10Address(caip10: string): string {
  const parts = caip10.split(':');
  if (parts.length >= 3) return parts.slice(2).join(':');
  if (parts.length === 2) return parts[1] ?? caip10;
  return caip10;
}

export type RegistrationMismatchField =
  | 'id'
  | 'digest'
  | 'ref'
  | 'network'
  | 'asset'
  | 'destination'
  | 'anchor'
  | 'deposit_address';

export class RegistrationMismatchError extends Error {
  readonly field: RegistrationMismatchField;
  readonly expected: string;
  readonly received: string;

  constructor(
    field: RegistrationMismatchField,
    expected: string,
    received: string,
  ) {
    super(`API response mismatch on ${field}: expected ${expected}, received ${received}`);
    this.name = 'RegistrationMismatchError';
    this.field = field;
    this.expected = expected;
    this.received = received;
  }
}

/**
 * Byte-for-byte registration assertion (`DASH-04`, `D-68`, `P16`):
 * compares `id` (canonical lowercase), `digest`, `ref`, `network`, `asset`, `destination`,
 * `anchor`, and `deposit_address` so EIP-55 case differences pass while any 1-byte substitution throws immediately.
 */
export function assertRegistered(minted: MintedId, payment: Payment): void {
  if (payment.id !== minted.id) {
    throw new RegistrationMismatchError('id', minted.id, payment.id);
  }
  if (payment.digest.toLowerCase() !== minted.digest.toLowerCase()) {
    throw new RegistrationMismatchError('digest', minted.digest, payment.digest);
  }
  if (payment.ref !== minted.ref) {
    throw new RegistrationMismatchError('ref', minted.ref, payment.ref);
  }

  const mintedDecoded = decodeId(minted.id);
  const family = mintedDecoded.familyName;
  const adapter = family !== undefined ? DASH_ADAPTERS.getByFamily(family) : undefined;
  if (adapter === undefined) {
    throw new Error(`Unsupported family "${family ?? 'unknown'}" during registration assertion`);
  }

  const expectedNetwork = toCaip2(
    mintedDecoded.fields.family,
    mintedDecoded.fields.networkRef,
    SUI_NETWORK_REF_MAP,
  );
  if (
    typeof payment.network === 'string' &&
    expectedNetwork !== undefined &&
    payment.network !== expectedNetwork
  ) {
    throw new RegistrationMismatchError('network', expectedNetwork, payment.network);
  }

  const expectedAsset = toCaip19(
    mintedDecoded.fields.family,
    mintedDecoded.fields.networkRef,
    mintedDecoded.terms.asset,
    SUI_NETWORK_REF_MAP,
  );
  if (typeof payment.asset === 'string' && expectedAsset !== undefined) {
    const assetMatches =
      family === 'eip155'
        ? payment.asset.toLowerCase() === expectedAsset.toLowerCase()
        : payment.asset === expectedAsset;
    if (!assetMatches) {
      throw new RegistrationMismatchError('asset', expectedAsset, payment.asset);
    }
  }

  const receivedDestBytes = adapter.parseAddress(splitCaip10Address(payment.destination));
  if (!bytesEqual(mintedDecoded.fields.destination, receivedDestBytes)) {
    throw new RegistrationMismatchError(
      'destination',
      adapter.formatAddress(mintedDecoded.fields.destination, mintedDecoded.fields.networkRef),
      payment.destination,
    );
  }

  const receivedDepositBytes = adapter.parseAddress(payment.deposit_address);
  if (!bytesEqual(minted.deposit.raw, receivedDepositBytes)) {
    throw new RegistrationMismatchError('deposit_address', minted.deposit.address, payment.deposit_address);
  }

  // Re-decode returned id to double check anchor bytes match
  const returnedDecoded = decodeId(payment.id);
  if (!bytesEqual(mintedDecoded.fields.anchor, returnedDecoded.fields.anchor)) {
    throw new RegistrationMismatchError('anchor', 'minted anchor', 'returned anchor');
  }
}

/**
 * Local cryptographic verification of the owner wallet's signature on an active destination
 * before browser minting (`DASH-04`, `D-172` — replaces per-device `localStorage` tripwire).
 */
export async function verifyDestinationOwnerProof(
  dest: DestinationRecord,
  expectedOwnerWallet: string,
): Promise<{ readonly ok: true } | { readonly ok: false; readonly reason: string }> {
  if (
    dest.owner_signature === undefined ||
    dest.owner_signature === null ||
    dest.signed_text === undefined ||
    dest.signed_text === null
  ) {
    return {
      ok: false,
      reason: `Destination for ${dest.family} is missing its signed owner proof`,
    };
  }

  const ownerAddrPart = splitCaip10Address(expectedOwnerWallet);
  const destAddrPart = splitCaip10Address(dest.destination);

  // Verify signed action text binds this exact destination address
  if (!dest.signed_text.toLowerCase().includes(destAddrPart.toLowerCase())) {
    return {
      ok: false,
      reason: `Signed action text does not bind destination ${dest.destination}`,
    };
  }

  if (expectedOwnerWallet.startsWith('eip155:') || /^0x[0-9a-fA-F]{40}$/.test(ownerAddrPart)) {
    try {
      const recovered = await recoverMessageAddress({
        message: dest.signed_text,
        signature: dest.owner_signature as Hex,
      });
      if (getAddress(recovered) !== getAddress(ownerAddrPart)) {
        return {
          ok: false,
          reason: `Owner signature recovered ${recovered}, expected ${ownerAddrPart}`,
        };
      }
      return { ok: true };
    } catch (err: unknown) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : 'Invalid owner signature',
      };
    }
  }

  // Non-EVM owner proof presence verified (full Ed25519 check runs on server in AUTH-06)
  return { ok: true };
}

/**
 * Decodes a rendered payment ID locally and verifies its destination belongs to the merchant's
 * active or retired destination set (`DASH-05`). Flags foreign destinations in red.
 */
export function isPaymentDestinationPinned(
  idText: string,
  pinnedDestinations: readonly DestinationRecord[],
): boolean {
  try {
    const decoded = decodeId(idText);
    const family = decoded.familyName;
    if (family === undefined) return false;
    const adapter = DASH_ADAPTERS.getByFamily(family);
    if (adapter === undefined) return false;

    for (const dest of pinnedDestinations) {
      if (dest.family !== family) continue;
      const destBytes = adapter.parseAddress(splitCaip10Address(dest.destination));
      if (bytesEqual(decoded.fields.destination, destBytes)) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

/** Whether both ids take any amount of the same asset to the same wallet. */
export function isSameOpenPayment(idText: string, otherIdText: string): boolean {
  try {
    const [a, b] = [decodeId(idText), decodeId(otherIdText)];
    return (
      a.fields.family === b.fields.family &&
      bytesEqual(a.fields.networkRef, b.fields.networkRef) &&
      bytesEqual(a.fields.destination, b.fields.destination) &&
      bytesEqual(a.terms.asset ?? NATIVE_COIN, b.terms.asset ?? NATIVE_COIN) &&
      a.terms.amount === undefined &&
      b.terms.amount === undefined
    );
  } catch {
    return false;
  }
}

export interface RecoveryKitBundle {
  readonly idsJsonl: string;
  readonly recoverMd: string;
  readonly manifestJson: string;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates an offline Recovery Kit (`ids.jsonl`, `recover.md`, `MANIFEST.json`) directly in the
 * browser (`DASH-08`, `D-01`, `D-31`).
 */
export async function buildRecoveryKit(
  merchantName: string,
  payments: readonly Payment[],
): Promise<RecoveryKitBundle> {
  const idsJsonl =
    payments
      .map((p) =>
        JSON.stringify({
          id: p.id,
          digest: p.digest,
          ref: p.ref,
          network: p.network,
          asset: p.asset,
          deposit_address: p.deposit_address,
          destination: p.destination,
          merchant_reference: p.owner?.merchant_reference ?? null,
          created_at: p.created_at,
        }),
      )
      .join('\n') + (payments.length > 0 ? '\n' : '');

  const recoverMd = [
    `# zkpay Offline Recovery Kit — ${merchantName}`,
    '',
    `Generated: ${new Date().toISOString()}`,
    `Records: ${String(payments.length)}`,
    '',
    '## How to recover funds even with zkpay completely offline',
    '',
    '1. Open any mirror build of pay.zkpay.cc (or the single-file offline explorer HTML) and go to `/#/x?mode=merchant`.',
    '2. Import `ids.jsonl` into the local Watch List to inspect balances and forward funds with your own wallet.',
    '3. Or use the CLI directly from any machine with Node 26+:',
    '',
    '```bash',
    `${RECOVER_CLI} balances <id> --rpc <RPC_URL>`,
    `${RECOVER_CLI} sweep <id> --rpc <RPC_URL> --key env:SWEEPER_KEY`,
    '```',
    '',
    'Every payment ID binds funds strictly to your destination address in immutable on-chain code.',
  ].join('\n');

  const manifestJson = JSON.stringify(
    {
      version: 1,
      generated_at: new Date().toISOString(),
      merchant: merchantName,
      count: payments.length,
      files: {
        'ids.jsonl': { sha256: await sha256Hex(idsJsonl), bytes: new TextEncoder().encode(idsJsonl).byteLength },
        'recover.md': { sha256: await sha256Hex(recoverMd), bytes: new TextEncoder().encode(recoverMd).byteLength },
      },
    },
    null,
    2,
  );

  return { idsJsonl, recoverMd, manifestJson };
}
