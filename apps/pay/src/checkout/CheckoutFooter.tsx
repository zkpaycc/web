import { ShieldCheckIcon } from 'lucide-react';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { PaymentDetails } from './PaymentDetails.tsx';
import { ProblemSolver } from './ProblemSolver.tsx';

interface CheckoutFooterProps {
  readonly payment: VerifiedPayment | undefined;
  readonly isChannel: boolean;
}

export default function CheckoutFooter({ payment, isChannel }: CheckoutFooterProps) {
  const { details: text } = useText();
  if (payment === undefined) return null;
  return (
    <div className="flex flex-col items-start gap-1 text-sm text-muted-foreground motion-safe:animate-stage-enter">
      <ProblemSolver payment={payment} isChannel={isChannel} />
      <p className="flex items-start gap-2 text-pretty">
        <ShieldCheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
        <span>
          {text.contractVerified}. {text.trust} <PaymentDetails payment={payment} />
        </span>
      </p>
    </div>
  );
}
