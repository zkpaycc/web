import { Button } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { cn } from 'cn';
import { QrCodeIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { useLanguage } from '../language.tsx';
import { coinName, formatMoney } from '../money.ts';
import { paymentRequestFor, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';

interface PaymentCodeProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
}

function CodePlaceholder() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Skeleton className="aspect-square w-full max-w-60 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-60 rounded-md" />
    </div>
  );
}

export function PaymentCode({ terms: { coin, display }, payment, amount }: PaymentCodeProps) {
  const language = useLanguage();
  const { qr: text } = language.text;
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
  const caption =
    amount === undefined
      ? text.any(coinName(coin, language), display.networkName)
      : text.exactly(formatMoney(amount, coin, language), display.networkName);
  const request = payment && paymentRequestFor(payment, amount);

  return (
    <div data-pay-control="true" className="flex flex-col gap-4">
      <Button
        variant="outline"
        className="w-full md:hidden"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={() => {
          setIsOpen((open) => !open);
        }}
      >
        <QrCodeIcon />
        {text.showOnPhone}
      </Button>
      <div id={id} className={cn('md:flex', isOpen ? 'flex' : 'hidden')}>
        {request === undefined ? (
          <CodePlaceholder />
        ) : (
          <PaymentQr
            address={request.address}
            caption={caption}
            {...(request.kind === 'uri' ? { requestUri: request.uri } : {})}
          />
        )}
      </div>
    </div>
  );
}
