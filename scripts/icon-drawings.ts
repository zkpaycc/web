import {
  HALF_PATH,
  HALF_TURN,
  LETTER_PATHS,
  LOGO_WIDTH,
  MARK_SIZE,
} from '../packages/ui/src/brand/mark.ts';
import { LIGHT_TOKENS } from '../packages/ui/src/tokens/tokens.ts';

const INK = LIGHT_TOKENS.text;
const PAPER = '#ffffff';
const GAP_PATH = 'M0 6h24v4L14 22h18v4H8v-4l10-12H0z';
const MARK = `<path d="${HALF_PATH}"/><path d="${HALF_PATH}" transform="${HALF_TURN}"/>`;

/** Android may crop the tile to a circle 80% as wide. The largest square inside that circle is 56% as wide as the tile. */
const MARK_SHARE_OF_TILE = 0.56;

export const SHARE_WIDTH = 1200;
export const SHARE_HEIGHT = 630;
/** Chat apps crop the picture to a square, and at this scale the whole logo stays inside it. */
const SHARE_LOGO_SCALE = 4;

const CENTRE = String(MARK_SIZE / 2);

function svg(width: number, height: number, shapes: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}">${shapes}</svg>\n`;
}

function tile(width: number, height: number, shapes: string): string {
  const ground = `<rect width="${String(width)}" height="${String(height)}" fill="${INK}"/>`;
  return svg(width, height, ground + shapes);
}

/** The gap is painted white, so that the dark mark still shows on a dark tab. */
export function faviconSvg(): string {
  const gap = `<path fill="${PAPER}" stroke="${PAPER}" d="${GAP_PATH}"/>`;
  return svg(MARK_SIZE, MARK_SIZE, `${gap}<g fill="${INK}">${MARK}</g>`);
}

export function homeScreenSvg(): string {
  const shrink = `translate(${CENTRE} ${CENTRE}) scale(${String(MARK_SHARE_OF_TILE)}) translate(-${CENTRE} -${CENTRE})`;
  return tile(MARK_SIZE, MARK_SIZE, `<g fill="${PAPER}" transform="${shrink}">${MARK}</g>`);
}

/** The picture that chat apps and social networks show next to a link. */
export function shareSvg(): string {
  const x = String((SHARE_WIDTH - LOGO_WIDTH * SHARE_LOGO_SCALE) / 2);
  const y = String((SHARE_HEIGHT - MARK_SIZE * SHARE_LOGO_SCALE) / 2);
  const place = `translate(${x} ${y}) scale(${String(SHARE_LOGO_SCALE)})`;
  const letters = Object.values(LETTER_PATHS).map((letter) => `<path d="${letter}"/>`);
  return tile(
    SHARE_WIDTH,
    SHARE_HEIGHT,
    `<g fill="${PAPER}" transform="${place}">${MARK}${letters.join('')}</g>`,
  );
}
