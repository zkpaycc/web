import { LIGHT_TOKENS } from '../tokens/tokens.ts';

export const MARK_SIZE = 32;
export const LOGO_WIDTH = 140.4;

const HALF = 'M0 0h18a14 14 0 0 1 14 14v8H14l10-12V6H0z';
const HALF_TURNED = 'M32 32H14A14 14 0 0 1 0 18V10h18L8 22v4h24z';

export const MARK_PATH = HALF + HALF_TURNED;

/** The gap between the halves. Only the favicon paints it, to stay readable on a dark tab. */
export const OPEN_PATH = 'M0 6h24v4L14 22h18v4H8v-4l10-12H0z';

const LETTERS = {
  z: 'M42 6h16v4L48 22h10v4H42v-4l10-12H42z',
  k: 'M61 0h4.4v12.6L70.9 6h5.8l-6.91 8.29L77.6 26h-5.41l-5.4-8.1-1.39 1.66V26H61z',
  p: 'M79.8 6h4.4v26h-4.4zM79.8 16a9.6 10.3 0 0 1 19.2 0a9.6 10.3 0 0 1-19.2 0zM84.4 16a5 6.3 0 0 0 10 0a5 6.3 0 0 0-10 0z',
  a: 'M116 6h4.4v20H116zM101.2 16a9.6 10.3 0 0 1 19.2 0a9.6 10.3 0 0 1-19.2 0zM105.8 16a5 6.3 0 0 0 10 0a5 6.3 0 0 0-10 0z',
  y: 'M122.2 6h4.9l4.2 9.77L135.5 6h4.9l-11.18 26h-4.9l4.53-10.53z',
} as const;

export const LOGO_PATH = MARK_PATH + Object.values(LETTERS).join('');

const INK = LIGHT_TOKENS.text;
const PAPER = '#ffffff';
const MARK_SHARE_OF_TILE = 0.56;

function svg(viewBox: readonly number[], shapes: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox.join(' ')}">${shapes}</svg>`;
}

export function faviconSvg(): string {
  return svg(
    [0, 0, MARK_SIZE, MARK_SIZE],
    `<path fill="${PAPER}" stroke="${PAPER}" d="${OPEN_PATH}"/><path fill="${INK}" d="${MARK_PATH}"/>`,
  );
}

/** Android may cut the tile to a circle of 80% of its width, and the corners of the mark have to survive that. */
export function homeScreenSvg(): string {
  const tile = MARK_SIZE / MARK_SHARE_OF_TILE;
  const start = (MARK_SIZE - tile) / 2;
  const [x, size] = [String(start), String(tile)];
  return svg(
    [start, start, tile, tile],
    `<rect x="${x}" y="${x}" width="${size}" height="${size}" fill="${INK}"/><path fill="${PAPER}" d="${MARK_PATH}"/>`,
  );
}
