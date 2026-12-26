import jsQR from 'jsqr';

const PIXELS_PER_SQUARE = 4;

export function scanQr(path: string, size: number): string | undefined {
  const width = size * PIXELS_PER_SQUARE;
  const pixels = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, x, y, length] of path.matchAll(/M(\d+) (\d+)h(\d+)v1/g)) {
    const left = Number(x) * PIXELS_PER_SQUARE;
    const right = left + Number(length) * PIXELS_PER_SQUARE;
    const top = Number(y) * PIXELS_PER_SQUARE;
    for (let row = top; row < top + PIXELS_PER_SQUARE; row += 1) {
      for (let column = left; column < right; column += 1) {
        const pixel = (row * width + column) * 4;
        pixels.fill(0, pixel, pixel + 3);
      }
    }
  }
  return jsQR(pixels, width, width)?.data;
}
