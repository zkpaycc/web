import { useMemo } from 'react';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { drawQr, type QrDrawing } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';
import { WholeAmounts } from '@zkpay/ui/payment/whole-amounts';

function tryDrawQr(payload: string, ecc: 'M' | 'H'): QrDrawing | null {
  try {
    return drawQr(payload, ecc);
  } catch {
    return null;
  }
}

interface QrCodeProps {
  readonly payload: string;
  /** How much of the code may be damaged: 15% with `M` and 30% with `H`, which needs more squares. */
  readonly ecc: 'M' | 'H';
  readonly caption: string;
}

function QrCode({ payload, ecc, caption }: QrCodeProps) {
  const strings = useUiStrings();
  const drawing = useMemo(() => tryDrawQr(payload, ecc), [payload, ecc]);
  return (
    <>
      {drawing !== null ? (
        <div className="w-full max-w-60 overflow-hidden rounded-xl border">
          <QrImage
            drawing={drawing}
            label={caption}
            data-qr-version={drawing.version}
            data-qr-ecc={ecc}
            className="block h-auto w-full"
          />
        </div>
      ) : (
        <Alert variant="warning">
          <AlertDescription>{strings.qrTooLarge}</AlertDescription>
        </Alert>
      )}
      <p className="max-w-xs text-center text-sm text-balance text-muted-foreground">
        <WholeAmounts>{caption}</WholeAmounts>
      </p>
    </>
  );
}

export { QrCode };
