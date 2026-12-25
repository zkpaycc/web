import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { useMemo } from 'react';
import { PaymentStop, type FinalStop } from '../components/PaymentStop.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import { readPaymentTerms, type PaymentTerms } from '../pipeline.ts';
import { useVerification } from '../use-verification.ts';
import { OpenCheckout } from './OpenCheckout.tsx';

const KINDS_WITH_RECORD: readonly FinalStop['kind'][] = ['unsupported', 'unknown_term', 'anchor_failed'];

function StoppedCheckout({ stop, id }: { readonly stop: FinalStop; readonly id: string }) {
  const { stops: text } = useText();
  const { href } = usePayEnvironment();
  return (
    <PaymentStop stop={stop}>
      {KINDS_WITH_RECORD.includes(stop.kind) ? (
        <Link href={href(`/x/${id}`)} className={buttonVariants({ variant: 'outline' })}>
          {text.openRecord}
        </Link>
      ) : null}
    </PaymentStop>
  );
}

function Checkout({ terms }: { readonly terms: PaymentTerms }) {
  const { apiBaseUrl } = usePayEnvironment();
  const { result, retry } = useVerification(terms, apiBaseUrl);
  if (result?.ok === false && result.stop.kind !== 'rpc_unreachable') {
    return <StoppedCheckout stop={result.stop} id={terms.id} />;
  }
  return (
    <OpenCheckout
      terms={terms}
      payment={result?.ok === true ? result : undefined}
      isNetworkDown={result?.ok === false}
      retry={retry}
    />
  );
}

export function CheckoutScreen({ idText }: { readonly idText: string }) {
  const reading = useMemo(() => readPaymentTerms(idText), [idText]);
  if (!reading.ok) return <StoppedCheckout stop={reading.stop} id={idText.trim()} />;
  return <Checkout key={reading.terms.id} terms={reading.terms} />;
}
