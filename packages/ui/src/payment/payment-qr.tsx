import { useState } from 'react';
import { Button } from '@zkpay/ui/components/button';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { QrCode } from '@zkpay/ui/payment/qr-code';

interface PaymentQrProps {
  readonly address: string;
  readonly requestUri?: string | undefined;
  readonly caption: string;
}

function PaymentQr({ address, requestUri, caption }: PaymentQrProps) {
  const strings = useUiStrings();
  const [wantsAddress, setWantsAddress] = useState(false);
  const isUri = requestUri !== undefined && !wantsAddress;
  const payload = isUri ? requestUri : address;

  return (
    <div data-slot="payment-qr" className="flex w-full flex-col items-center gap-3">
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
        <CopyValue long className="text-xs">{payload}</CopyValue>
      </Disclosure>
    </div>
  );
}

export { PaymentQr };
