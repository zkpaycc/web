import { HALF_PATH, HALF_TURN, MARK_SIZE } from '../packages/ui/src/brand/mark.ts';
import { LIGHT_TOKENS } from '../packages/ui/src/tokens/tokens.ts';

const INK = LIGHT_TOKENS.text;
const PAPER = '#ffffff';
const GAP_PATH = 'M0 6h24v4L14 22h18v4H8v-4l10-12H0z';

/** Android may crop the tile to a circle 80% as wide. The largest square inside that circle is 56% as wide as the tile. */
const MARK_SHARE_OF_TILE = 0.56;

const SIZE = String(MARK_SIZE);
const CENTRE = String(MARK_SIZE / 2);

function svg(shapes: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">${shapes}</svg>\n`;
}

function mark(attributes: string): string {
  return `<g ${attributes}><path d="${HALF_PATH}"/><path d="${HALF_PATH}" transform="${HALF_TURN}"/></g>`;
}

/** The gap is painted white, so that the dark mark still shows on a dark tab. */
export function faviconSvg(): string {
  return svg(`<path fill="${PAPER}" stroke="${PAPER}" d="${GAP_PATH}"/>${mark(`fill="${INK}"`)}`);
}

export function homeScreenSvg(): string {
  const shrink = `translate(${CENTRE} ${CENTRE}) scale(${String(MARK_SHARE_OF_TILE)}) translate(-${CENTRE} -${CENTRE})`;
  return svg(
    `<rect width="${SIZE}" height="${SIZE}" fill="${INK}"/>${mark(`fill="${PAPER}" transform="${shrink}"`)}`,
  );
}
