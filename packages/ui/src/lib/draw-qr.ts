import { encode } from 'uqr';

export interface QrDrawing {
  readonly size: number;
  readonly version: number;
  readonly path: string;
}

/** One rectangle for each run of dark squares, so a page that ships the drawing stays small. */
function drawRow(row: readonly boolean[], y: number): string {
  let path = '';
  let start = 0;
  while (start < row.length) {
    let end = start;
    while (row[end] === true) end += 1;
    if (end > start) path += `M${String(start)} ${String(y)}h${String(end - start)}v1H${String(start)}z`;
    start = end + 1;
  }
  return path;
}

/** Throws when the payload does not fit into a QR code. */
export function drawQr(payload: string, ecc: 'L' | 'M' | 'H', border = 4): QrDrawing {
  const { data, size, version } = encode(payload, { ecc, border });
  return { size, version, path: data.map(drawRow).join('') };
}
