import { FileTextIcon, ShieldCheckIcon } from 'lucide-react';
import { PaymentRef } from '../components/PaymentRef.tsx';
import { RecordLink } from '../components/RecordLink.tsx';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { PaymentDetails } from './PaymentDetails.tsx';
import { ProblemSolver } from './ProblemSolver.tsx';

interface CheckoutFooterProps {
  readonly payment: VerifiedPayment | undefined;
  readonly hasRef: boolean;
}

export default function CheckoutFooter({ payment, hasRef }: CheckoutFooterProps) {
  const { details: text } = useText();
  if (payment === undefined) return null;
  return (
    <div className="flex flex-col gap-4 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="-mx-4 flex flex-wrap">
          <ProblemSolver payment={payment} />
          <RecordLink id={payment.id} variant="ghost">
            <FileTextIcon aria-hidden="true" />
            {text.openRecord}
          </RecordLink>
        </div>
        {hasRef ? <PaymentRef>{payment.paymentRef}</PaymentRef> : null}
      </div>
      <div className="flex items-start gap-2 border-t pt-4">
        <ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        <p className="text-pretty">
          {text.contractVerified}. {text.trust} <PaymentDetails payment={payment} />
        </p>
      </div>
    </div>
  );
}
