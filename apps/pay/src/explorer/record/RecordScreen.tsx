import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { useMemo, useState, type Ref } from 'react';
import { PaymentStop, type FinalStop } from '../../components/PaymentStop.tsx';
import type { AddressGate } from '../../components/UncheckedAddress.tsx';
import { usePayEnvironment } from '../../environment.ts';
import { usePageTitle, useText } from '../../language.tsx';
import { progressOf } from '../../payment-progress.ts';
import { readPaymentTerms, sumOf, type PaymentTerms, type VerifiedPayment } from '../../pipeline.ts';
import type { PayStateParams } from '../../router.ts';
import { useVerification } from '../../use-verification.ts';
import { ForwardScreen } from '../forward/ForwardScreen.tsx';
import { WatchPayment } from '../watch/WatchPayment.tsx';
import { useFasterHistory, useZkpayHistory } from '../zkpay-history.ts';
import { ExportRecord } from './ExportRecord.tsx';
import { History } from './History.tsx';
import { ReadOnlyRecord, UnreachableRecord } from './ReadOnlyRecord.tsx';
import { ReceiveCard } from './ReceiveCard.tsx';
import { RecordSummary, type CheckedRecord } from './RecordSummary.tsx';
import { summarise } from './summary.ts';
import { TechnicalDetails } from './TechnicalDetails.tsx';

interface RecordProps extends AddressGate {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly isAddressHidden: boolean;
  readonly addressRef: Ref<HTMLDivElement>;
  readonly isTechnical: boolean;
}

function Record({ terms, payment, isAddressHidden, addressRef, isTechnical, onReveal, retry }: RecordProps) {
  const { record: text } = useText();
  const choice = useFasterHistory();
  const history = useZkpayHistory(terms.id, choice.apiBaseUrl);
  usePageTitle(text.title);
  const known = payment !== undefined && history?.kind === 'payment' ? history.payment : undefined;
  const progress = progressOf({
    asked: terms.decoded.terms.amount,
    payment: known ?? null,
    highestBalance: sumOf(payment?.balances ?? []),
  });
  const checked: CheckedRecord | undefined = payment && {
    payment,
    progress,
    summary: summarise(payment, known),
    isAddressHidden,
    onReveal,
    retry,
  };
  return (
    <div className="flex flex-col gap-6">
      <RecordSummary terms={terms} checked={checked} addressRef={addressRef} />
      <History choice={choice} history={history} />
      {isAddressHidden ? null : <ReceiveCard terms={terms} payment={payment} progress={progress} />}
      <WatchPayment terms={terms} />
      <TechnicalDetails decoded={terms.decoded} anchor={payment?.anchor} isOpen={isTechnical} />
    </div>
  );
}

interface StoppedRecordProps {
  readonly stop: FinalStop;
  readonly terms?: PaymentTerms;
}

function StoppedRecord({ stop, terms }: StoppedRecordProps) {
  const { explorer: text } = useText();
  const { href } = usePayEnvironment();
  if (stop.kind === 'unsupported' || stop.kind === 'anchor_failed') return <ReadOnlyRecord stop={stop} terms={terms} />;
  return (
    <PaymentStop stop={stop}>
      <Link href={href('/x')} className={buttonVariants({ variant: 'outline' })}>
        {text.backToExplorer}
      </Link>
    </PaymentStop>
  );
}

interface CheckedScreenProps {
  readonly terms: PaymentTerms;
  readonly state: PayStateParams;
}

function CheckedScreen({ terms, state: { area, open, view } }: CheckedScreenProps) {
  // Whatever zkpay says about the address, this area works without asking it.
  const { result, retry } = useVerification(terms, null);
  const [isRevealed, setIsRevealed] = useState(false);
  const payment = result?.ok === true ? result : undefined;
  const isAddressHidden = payment?.crossCheck.kind === 'unchecked' && !isRevealed;
  const isMissingSomething = area === 'forward' ? payment?.balances.length === 0 : isAddressHidden;
  const successor = useFocusAfterAlert(result?.ok === false || isMissingSomething);

  if (result?.ok === false) {
    const { stop } = result;
    if (stop.kind === 'rpc_unreachable') return <UnreachableRecord terms={terms} retry={retry} />;
    return <StoppedRecord stop={stop} terms={terms} />;
  }
  if (view === 'export') {
    return (
      <ExportRecord
        terms={terms}
        address={isAddressHidden ? undefined : payment?.deposit.address}
        isChecking={result === undefined}
      />
    );
  }
  if (area === 'forward') {
    return <ForwardScreen terms={terms} payment={payment} recipientRef={successor} retry={retry} />;
  }
  return (
    <Record
      terms={terms}
      payment={payment}
      isAddressHidden={isAddressHidden}
      addressRef={successor}
      onReveal={() => {
        setIsRevealed(true);
      }}
      retry={retry}
      isTechnical={open.includes('anatomy')}
    />
  );
}

interface RecordScreenProps {
  readonly id: string;
  readonly state: PayStateParams;
}

export function RecordScreen({ id, state }: RecordScreenProps) {
  const reading = useMemo(() => readPaymentTerms(id, 'explorer'), [id]);
  if (!reading.ok) return <StoppedRecord stop={reading.stop} />;
  return <CheckedScreen key={reading.terms.id} terms={reading.terms} state={state} />;
}
