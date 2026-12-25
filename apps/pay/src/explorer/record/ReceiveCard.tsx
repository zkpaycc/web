import { buttonVariants } from '@zkpay/ui/components/button';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Link } from '@zkpay/ui/components/link';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { TriangleAlertIcon } from 'lucide-react';
import { AddressNotes } from '../../components/AddressNotes.tsx';
import { AmountToPay } from '../../components/AmountToPay.tsx';
import { DisclosureCard } from '../../components/DisclosureCard.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { useLanguage, useText } from '../../language.tsx';
import { coinName, formatMoney } from '../../money.ts';
import type { PaymentProgress } from '../../payment-progress.ts';
import { paymentRequestFor, type VerifiedPayment } from '../../pipeline.ts';
import { useSolanaCosts } from '../../solana-costs.ts';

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
  readonly payment: VerifiedPayment;
  readonly progress: PaymentProgress;
}

export function ReceiveCard({ payment, progress: { controls, due, missing, received } }: ReceiveCardProps) {
  const language = useLanguage();
  const { record: text, qr } = language.text;
  const { href } = usePayEnvironment();
  const costs = useSolanaCosts(payment);
  const { coin, display } = payment;
  const request = paymentRequestFor(payment, due);
  const caption =
    due === undefined
      ? qr.any(coinName(coin, language), display.networkName)
      : qr.exactly(formatMoney(due, coin, language), display.networkName);

  return (
    <div data-testid="explorer-record-receive-card" data-source="local">
      {payment.decoded.payable ? (
        <DisclosureCard title={text.receive} isOpen={controls === 'open'}>
          <div className="grid grid-cols-1 gap-6 text-foreground md:grid-cols-[minmax(0,1fr)_15rem]">
            <div className="flex flex-col items-start gap-4">
              <AmountToPay terms={payment} due={due} isRemainder={missing > 0n && received > 0n} isPageHeading={false} />
              <AddressNotes terms={payment} costs={costs} />
              <Link href={href(`/p/${payment.id}`)} className={buttonVariants({ variant: 'outline' })}>
                {text.openCheckout}
              </Link>
            </div>
            <PaymentQr
              address={request.address}
              caption={caption}
              {...(request.kind === 'uri' ? { requestUri: request.uri } : {})}
            />
          </div>
        </DisclosureCard>
      ) : (
        <UnknownTerms />
      )}
    </div>
  );
}
