import { getBase58Decoder, getBase58Encoder } from '@solana/kit';
import { describe, expect, it } from 'vitest';
import { someBytes } from '../../test/bytes.ts';
import { decodeBase58, encodeBase58 } from './base58.ts';

describe('base58', () => {
  const SAMPLES: readonly (readonly [string, Uint8Array])[] = [
    ['nothing', new Uint8Array()],
    ['an address of zeros', new Uint8Array(32)],
    ['zeros in front', Uint8Array.of(0, 0, 1, 2)],
    ['an address', someBytes(32)],
    ['a signature', someBytes(64)],
    ['the highest bytes', new Uint8Array(32).fill(255)],
  ];

  it.each(SAMPLES)('writes %s as @solana/kit does', (_name, bytes) => {
    expect(encodeBase58(bytes)).toBe(getBase58Decoder().decode(bytes));
  });

  it.each(SAMPLES)('reads %s as @solana/kit does', (_name, bytes) => {
    const text = getBase58Decoder().decode(bytes);

    expect(decodeBase58(text)).toEqual(Uint8Array.from(getBase58Encoder().encode(text)));
    expect(decodeBase58(text)).toEqual(bytes);
  });

  it('refuses a character that base58 leaves out', () => {
    expect(() => decodeBase58('10')).toThrow(RangeError);
  });
});
