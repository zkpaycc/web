import { useMemo } from 'react';
import { PaymentStop, type FinalStop } from '../components/PaymentStop.tsx';
import { RecordLink } from '../components/RecordLink.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import { readPaymentTerms, type PaymentTerms } from '../pipeline.ts';
import type { PayStateParams } from '../router.ts';
import { useVerification } from '../use-verification.ts';
import { OpenCheckout } from './OpenCheckout.tsx';

const KINDS_WITH_RECORD: readonly FinalStop['kind'][] = ['unsupported', 'unknown_term', 'anchor_failed'];
const DEFAULT_STATE: PayStateParams = { open: [] };

function StoppedCheckout({ stop, id }: { readonly stop: FinalStop; readonly id: string }) {
  const { stops: text } = useText();
  return (
    <PaymentStop stop={stop}>
      {KINDS_WITH_RECORD.includes(stop.kind) ? (
        <RecordLink id={id} variant="outline">
          {text.openRecord}
        </RecordLink>
      ) : null}
    </PaymentStop>
  );
}

interface CheckoutProps {
  readonly terms: PaymentTerms;
  readonly state: PayStateParams;
  readonly onNavigate?: ((href: string) => void) | undefined;
}

function Checkout({ terms, state, onNavigate }: CheckoutProps) {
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
      state={state}
      onNavigate={onNavigate}
    />
  );
}

export function CheckoutScreen({
  idText,
  state = DEFAULT_STATE,
  onNavigate,
}: {
  readonly idText: string;
  readonly state?: PayStateParams;
  readonly onNavigate?: (href: string) => void;
}) {
  const reading = useMemo(() => readPaymentTerms(idText), [idText]);
  if (!reading.ok) return <StoppedCheckout stop={reading.stop} id={idText.trim()} />;
  return <Checkout key={reading.terms.id} terms={reading.terms} state={state} onNavigate={onNavigate} />;
}
