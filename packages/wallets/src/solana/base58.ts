import { base58 } from '@scure/base';

export function encodeBase58(bytes: Uint8Array): string {
  return bytes.length === 0 ? '' : base58.encode(bytes);
}

export function decodeBase58(encoded: string): Uint8Array {
  if (encoded.length === 0) return new Uint8Array(0);
  try {
    return base58.decode(encoded);
  } catch (error) {
    throw new RangeError(error instanceof Error ? error.message : 'Invalid base58 string', {
      cause: error,
    });
  }
}
