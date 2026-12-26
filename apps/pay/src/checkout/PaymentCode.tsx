import { Button } from '@zkpay/ui/components/button';
import { cn } from 'cn';
import { ChevronDownIcon, QrCodeIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { RequestCode } from '../components/RequestCode.tsx';
import { useText } from '../language.tsx';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';

interface PaymentCodeProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
}

export function PaymentCode({ terms, payment, amount }: PaymentCodeProps) {
  const { qr: text } = useText();
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();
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
        {text.otherDevice}
        <ChevronDownIcon className={isOpen ? 'rotate-180' : undefined} />
      </Button>
      <div id={id} className={cn('md:flex', isOpen ? 'flex' : 'hidden')}>
        <RequestCode terms={terms} payment={payment} amount={amount} />
      </div>
    </div>
  );
}
