import type { ComponentProps } from 'react';
import type { QrDrawing } from '@zkpay/ui/lib/draw-qr';

interface QrImageProps extends ComponentProps<'svg'> {
  readonly drawing: QrDrawing;
  readonly label: string;
}

/** Dark on light in every theme, because many scanners can't read it the other way round. */
function QrImage({ drawing: { size, path }, label, ...props }: QrImageProps) {
  return (
    <svg
      data-slot="qr-image"
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      {...props}
    >
      <rect width={size} height={size} fill="#ffffff" />
      <path d={path} fill="#090d16" />
    </svg>
  );
}

export { QrImage };
