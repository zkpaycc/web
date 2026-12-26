import {
  IdError,
  decodeId,
  digest,
  digestHex,
  paymentRef,
  type AnyFamilyAdapter,
  type DecodedId,
} from '@zkpay/core';
import type { Coin } from './money.ts';
import { PAY_ADAPTERS, resolvePaymentDisplay, type PaymentDisplay } from './registry.ts';

const PAY_FAMILIES = ['eip155', 'solana', 'sui'] as const;

export type PayFamily = (typeof PAY_FAMILIES)[number];

export interface PaymentTerms {
  readonly id: string;
  readonly decoded: DecodedId;
  readonly family: PayFamily;
  readonly adapter: AnyFamilyAdapter;
  readonly digestHex: string;
  readonly paymentRef: string;
  readonly display: PaymentDisplay;
  readonly coin: Coin;
  readonly destination: string;
  readonly caseSensitive: boolean;
}

export type TermsStop =
  | { readonly kind: 'damaged' }
  | { readonly kind: 'mixed_case' }
  | { readonly kind: 'unsupported'; readonly decoded: DecodedId; readonly reason: string }
  | { readonly kind: 'unknown_term'; readonly decoded: DecodedId; readonly tags: readonly number[] };

interface StoppedReading {
  readonly ok: false;
  readonly stop: TermsStop;
}

export type TermsReading = { readonly ok: true; readonly terms: PaymentTerms } | StoppedReading;

function stopWith(stop: TermsStop): StoppedReading {
  return { ok: false, stop };
}

function decodeOrStop(text: string): DecodedId | StoppedReading {
  try {
    return decodeId(text);
  } catch (error) {
    const isMixedCase = error instanceof IdError && error.code === 'ID_TEXT_CASE';
    return stopWith({ kind: isMixedCase ? 'mixed_case' : 'damaged' });
  }
}

/** The explorer also opens a payment with terms that this page must understand and doesn't (`SPEC.md` 3.1). */
export function readPaymentTerms(text: string, mode: 'checkout' | 'explorer' = 'checkout'): TermsReading {
  const decoded = decodeOrStop(text.trim());
  if ('ok' in decoded) return decoded;

  const notUnderstood = decoded.unknownTerms.filter(({ mustUnderstand }) => mustUnderstand);
  if (mode === 'checkout' && (!decoded.payable || notUnderstood.length > 0)) {
    return stopWith({ kind: 'unknown_term', decoded, tags: notUnderstood.map(({ tag }) => tag) });
  }

  const { familyName, fields } = decoded;
  const family = PAY_FAMILIES.find((name) => name === familyName);
  const adapter = family === undefined ? undefined : PAY_ADAPTERS.getByFamily(family);
  if (family === undefined || adapter?.schemes.includes(fields.scheme) !== true) {
    const reason = `Unsupported scheme ${familyName ?? String(fields.family)}/${String(fields.scheme)}`;
    return stopWith({ kind: 'unsupported', decoded, reason });
  }

  const display = resolvePaymentDisplay(decoded, adapter);
  const { assetRef, registryAsset } = display;
  return {
    ok: true,
    terms: {
      id: text.trim().toLowerCase(),
      decoded,
      family,
      adapter,
      digestHex: digestHex(decoded.payload),
      paymentRef: paymentRef(digest(decoded.payload)),
      display,
      coin: { symbol: registryAsset?.symbol, decimals: assetRef.decimals, isNative: assetRef.raw === null },
      destination: adapter.formatAddress(fields.destination, fields.networkRef),
      caseSensitive: family === 'solana',
    },
  };
}
