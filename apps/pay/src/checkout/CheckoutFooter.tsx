import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { FileTextIcon, ShieldCheckIcon } from 'lucide-react';
import { PaymentRef } from '../components/PaymentRef.tsx';
import { usePayEnvironment } from '../environment.ts';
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
  const { href } = usePayEnvironment();
  if (payment === undefined) return null;
  return (
    <div className="flex flex-col gap-4 text-sm text-muted-foreground">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="-mx-4 flex flex-wrap">
          <ProblemSolver payment={payment} />
          <Link href={href(`/x/${payment.id}`)} className={buttonVariants({ variant: 'ghost' })}>
            <FileTextIcon aria-hidden="true" />
            {text.openRecord}
          </Link>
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
