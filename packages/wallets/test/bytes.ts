import { encodeBase58 } from '../src/index.ts';

export function keyOf(number: number): string {
  return encodeBase58(new Uint8Array(32).fill(number));
}

export function someBytes(length: number): Uint8Array {
  return Uint8Array.from({ length }, (_, index) => (index * index * 31 + index * 7 + length) % 256);
}
