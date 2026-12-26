import { encode } from 'uqr';
import { describe, expect, it } from 'vitest';
import { scanQr } from '../../test/scan-qr.ts';
import { drawQr } from './draw-qr.ts';

const EVM_TOKEN = '0xA0b1C2d3E4f5A6b7C8d9E0f1A2b3C4d5E6f7A8b9';
const EVM_ADDRESS = '0x9F3a6c1e5B7D2048aA61c3f09E4D7B12AA61C3F0';
const LONGEST_AMOUNT = String(2n ** 256n - 1n);

function paint(path: string, size: number): boolean[][] {
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1H\1z/g)) {
    grid[Number(y)]?.fill(true, Number(x), Number(x) + Number(width));
  }
  return grid;
}

/** Every character that an id can have, as often as the longest id needs. */
const ID_CHARACTERS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'.repeat(26);

const idOfLength = (length: number): string => `zkpay1${ID_CHARACTERS}`.slice(0, length);

describe('drawQr', () => {
  it.each(['L', 'M', 'H'] as const)('draws every dark square of the code and no other at level %s', (ecc) => {
    const payload = 'https://pay.zkpay.cc/p/zkpay1example';
    const { path, size } = drawQr(payload, ecc);

    expect(paint(path, size)).toEqual(encode(payload, { ecc, border: 4 }).data);
  });

  it.each([
    [115, 6],
    [169, 8],
    [268, 10],
    [304, 11],
    [328, 11],
    [428, 13],
    [832, 19],
  ])('holds the printed link of an id with %i characters in version %i', (length, version) => {
    const link = `https://pay.zkpay.cc/p/${idOfLength(length)}`.toUpperCase();
    const drawing = drawQr(link, 'M');

    expect(scanQr(drawing.path, drawing.size)).toBe(link);
    expect(drawing.version).toBe(version);
  });

  it.each([
    ['the request for a token', `ethereum:${EVM_TOKEN}@8453/transfer?address=${EVM_ADDRESS}&uint256=25000000`, 'M', 8],
    ['the longest request', `ethereum:${EVM_TOKEN}@8453/transfer?address=${EVM_ADDRESS}&uint256=${LONGEST_AMOUNT}`, 'M', 10],
    ['the request for a coin', `ethereum:${EVM_ADDRESS}@8453?value=10000000000000000`, 'M', 5],
    ['an EVM address', EVM_ADDRESS, 'H', 5],
    ['a Solana address', 'GthHv5Dkk15SvJVU1uPhChJDwSEQKpqkqzkgNouJQC2m', 'H', 5],
    ['a Sui address', `0x${'5d'.repeat(32)}`, 'H', 8],
  ] as const)('holds %s in a code that a phone reads from a screen', (_what, payload, ecc, version) => {
    const drawing = drawQr(payload, ecc);

    expect(scanQr(drawing.path, drawing.size)).toBe(payload);
    expect(drawing.version).toBe(version);
  });

  it('refuses a payload that no QR code can hold', () => {
    expect(() => drawQr('x'.repeat(5000), 'M')).toThrow(RangeError);
  });
});
