import { cn } from 'cn';
import { useState } from 'react';
import { Button } from '@zkpay/ui/components/button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { QrCode } from '@zkpay/ui/payment/qr-code';

interface PaymentQrProps {
  readonly address: string;
  readonly requestUri?: string;
  readonly caption: string;
  readonly className?: string;
}

function PaymentQr({ address, requestUri, caption, className }: PaymentQrProps) {
  const strings = useUiStrings();
  const [wantsAddress, setWantsAddress] = useState(false);
  const isUri = requestUri !== undefined && !wantsAddress;
  const payload = isUri ? requestUri : address;

  return (
    <div data-slot="payment-qr" className={cn('flex w-full flex-col items-center gap-3', className)}>
      <QrCode payload={payload} ecc={isUri ? 'M' : 'H'} caption={caption} />
      {requestUri !== undefined ? (
        <div className="flex flex-col items-center text-sm text-muted-foreground">
          {wantsAddress ? null : <p>{strings.qrTrouble}</p>}
          <Button
            variant="link"
            size="sm"
            onClick={() => {
              setWantsAddress((wanted) => !wanted);
            }}
          >
            {wantsAddress ? strings.qrFullRequest : strings.qrAddressOnly}
          </Button>
        </div>
      ) : null}
      <Disclosure title={strings.qrContents} className="w-full border-t">
        <CopyValue className="text-xs break-all">{payload}</CopyValue>
      </Disclosure>
    </div>
  );
}

export { PaymentQr };
