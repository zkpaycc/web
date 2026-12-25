import { encode } from 'uqr';
import { describe, expect, it } from 'vitest';
import { drawQr } from './QrImage.tsx';

/** Paints the path on a grid the way a browser fills it. */
function paint(path: string, size: number): boolean[][] {
  const grid = Array.from({ length: size }, () => Array.from({ length: size }, () => false));
  for (const [, x, y, width] of path.matchAll(/M(\d+) (\d+)h(\d+)v1H\1z/g)) {
    grid[Number(y)]?.fill(true, Number(x), Number(x) + Number(width));
  }
  return grid;
}

describe('drawQr', () => {
  it.each(['L', 'M', 'H'] as const)('draws every dark square of the code and no other at level %s', (ecc) => {
    const payload = 'https://pay.zkpay.cc/p/zkpay1example';
    const { path, size } = drawQr(payload, ecc);

    expect(paint(path, size)).toEqual(encode(payload, { ecc, border: 4 }).data);
  });

  it('refuses a payload that no QR code can hold', () => {
    expect(() => drawQr('x'.repeat(5000), 'M')).toThrow(RangeError);
  });
});
