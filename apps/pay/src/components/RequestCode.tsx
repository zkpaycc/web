import { Skeleton } from '@zkpay/ui/components/skeleton';
import { PaymentQr } from '@zkpay/ui/payment/payment-qr';
import { useLanguage } from '../language.tsx';
import { coinName, formatMoney } from '../money.ts';
import { paymentRequestFor, type PaymentTerms, type VerifiedPayment } from '../pipeline.ts';

function CodePlaceholder() {
  return (
    <div className="flex w-full flex-col items-center gap-3">
      <Skeleton className="aspect-square w-full max-w-60 rounded-xl" />
      <Skeleton className="h-10 w-full max-w-60 rounded-md" />
    </div>
  );
}

interface RequestCodeProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly amount: bigint | undefined;
}

export function RequestCode({ terms: { coin, display }, payment, amount }: RequestCodeProps) {
  const language = useLanguage();
  const { qr: text } = language.text;
  if (payment === undefined) return <CodePlaceholder />;

  const request = paymentRequestFor(payment, amount);
  const caption =
    amount === undefined
      ? text.any(coinName(coin, language), display.networkName)
      : text.exactly(formatMoney(amount, coin, language), display.networkName);
  return (
    <PaymentQr
      address={request.address}
      caption={caption}
      {...(request.kind === 'uri' ? { requestUri: request.uri } : {})}
    />
  );
}
