import { cn } from 'cn';
import { useMemo, useState } from 'react';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { drawQr, type QrDrawing } from '@zkpay/ui/lib/draw-qr';
import { QrImage } from '@zkpay/ui/payment/qr-image';

interface PaymentQrProps {
  readonly address: string;
  /** The request that a wallet fills its send form from. Without one, the code holds the bare address. */
  readonly requestUri?: string;
  readonly caption: string;
  readonly className?: string;
}

function tryDrawQr(payload: string, ecc: 'M' | 'H'): QrDrawing | null {
  try {
    return drawQr(payload, ecc);
  } catch {
    return null;
  }
}

function PaymentQr({ address, requestUri, caption, className }: PaymentQrProps) {
  const strings = useUiStrings();
  const [wantsAddress, setWantsAddress] = useState(false);
  const isUri = requestUri !== undefined && !wantsAddress;
  const payload = isUri ? requestUri : address;
  const ecc = isUri ? 'M' : 'H';
  const drawing = useMemo(() => tryDrawQr(payload, ecc), [payload, ecc]);

  return (
    <div data-slot="payment-qr" className={cn('flex w-full flex-col items-center gap-3', className)}>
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
      <p className="max-w-xs text-center text-sm text-pretty text-muted-foreground">{caption}</p>
      {requestUri !== undefined ? (
        <Button
          variant="link"
          onClick={() => {
            setWantsAddress((wanted) => !wanted);
          }}
        >
          {wantsAddress ? strings.qrFullRequest : strings.qrAddressOnly}
        </Button>
      ) : null}
      <Disclosure title={strings.qrContents} className="w-full border-t">
        <CopyValue className="text-xs break-all">{payload}</CopyValue>
      </Disclosure>
    </div>
  );
}

export { PaymentQr };
