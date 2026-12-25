import type { ReactElement } from 'react';
import { encode } from 'uqr';

interface QrDrawing {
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

interface QrImageProps {
  readonly drawing: QrDrawing;
  readonly label: string;
}

export function QrImage({ drawing: { size, path }, label }: QrImageProps): ReactElement {
  return (
    <svg viewBox={`0 0 ${String(size)} ${String(size)}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={size} height={size} fill="var(--zk-qr-bg)" />
      <path d={path} fill="var(--zk-qr-fg)" />
    </svg>
  );
}
