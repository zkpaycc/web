import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { TriangleAlertIcon } from 'lucide-react';
import { AddressNotes } from '../../components/AddressNotes.tsx';
import { AmountToPay } from '../../components/AmountToPay.tsx';
import { DisclosureCard } from '../../components/DisclosureCard.tsx';
import { RequestCode } from '../../components/RequestCode.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useText } from '../../language.tsx';
import type { PaymentProgress } from '../../payment-progress.ts';
import type { PaymentTerms, VerifiedPayment } from '../../pipeline.ts';
import { useSolanaCosts, usualSolanaCosts } from '../../solana-costs.ts';

function UnknownTerms() {
  const { record: text } = useText();
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertDescription className="text-foreground">{text.unknownTerms}</AlertDescription>
    </Alert>
  );
}

interface ReceiveCardProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly progress: PaymentProgress;
}

export function ReceiveCard({ terms, payment, progress: { controls, due, missing, received } }: ReceiveCardProps) {
  const { record: text } = useText();
  const { href } = usePayEnvironment();
  const costs = useSolanaCosts(payment) ?? usualSolanaCosts(terms);

  return (
    <div data-testid="explorer-record-receive-card" data-source="local">
      {terms.decoded.payable ? (
        <DisclosureCard title={text.receive} isOpen={controls === 'open'}>
          <div className="grid grid-cols-1 gap-6 text-foreground md:grid-cols-[minmax(0,1fr)_15rem]">
            <div className="flex flex-col items-start gap-4">
              <AmountToPay terms={terms} due={due} isRemainder={missing > 0n && received > 0n} isPageHeading={false} />
              <AddressNotes terms={terms} costs={costs} />
              <Link href={href(`/p/${terms.id}`)} className={buttonVariants({ variant: 'outline' })}>
                {text.openCheckout}
              </Link>
            </div>
            <RequestCode terms={terms} payment={payment} amount={due} />
          </div>
        </DisclosureCard>
      ) : (
        <UnknownTerms />
      )}
    </div>
  );
}
