import { FAMILY_CODES, encodeId, type Term } from '@zkpay/core';

export function newPaymentId(terms: readonly Term[] = []): string {
  return encodeId({
    family: FAMILY_CODES.eip155,
    scheme: 1,
    networkRef: Uint8Array.of(0x21, 0x05),
    anchor: new Uint8Array(20).fill(0x11),
    destination: new Uint8Array(20).fill(0x22),
    nonce: crypto.getRandomValues(new Uint8Array(16)),
    terms,
  });
}

export function longestPaymentId(): string {
  return newPaymentId([
    { tag: 0x7d, value: new Uint8Array(255) },
    { tag: 0x7e, value: new Uint8Array(187) },
  ]);
}

export function withTypo(id: string): string {
  return `${id.slice(0, -1)}${id.endsWith('q') ? 'p' : 'q'}`;
}
