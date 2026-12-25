import { digest, paymentRef, type DecodedId } from '@zkpay/core';
import { Alert, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { TriangleAlertIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { NetworkDown } from '../../components/NetworkDown.tsx';
import { usePageTitle, useText } from '../../language.tsx';
import type { PaymentTerms, VerificationStop } from '../../pipeline.ts';
import type { Retry } from '../../use-verification.ts';
import { RecordHeading } from './RecordHeading.tsx';
import { TechnicalDetails } from './TechnicalDetails.tsx';

export type ReadableStop = Extract<
  VerificationStop,
  { readonly kind: 'unsupported' | 'unknown_term' | 'anchor_failed' }
>;

function PlainHeading({ decoded }: { readonly decoded: DecodedId }) {
  const { record: text } = useText();
  return (
    <div className="flex flex-col gap-1">
      <h1 className="text-2xl font-semibold">{text.title}</h1>
      <p className="text-sm text-muted-foreground">
        {text.ref} <CopyValue className="text-foreground">{paymentRef(digest(decoded.payload))}</CopyValue>
      </p>
    </div>
  );
}

interface LayoutProps {
  readonly decoded: DecodedId;
  readonly terms: PaymentTerms | undefined;
  readonly failure?: string | undefined;
  readonly children: ReactNode;
}

function Layout({ decoded, terms, failure, children }: LayoutProps) {
  usePageTitle(useText().record.title);
  return (
    <div className="flex flex-col gap-6">
      {terms === undefined ? <PlainHeading decoded={decoded} /> : <RecordHeading terms={terms} />}
      {children}
      <TechnicalDetails decoded={decoded} failure={failure} isOpen />
    </div>
  );
}

interface ReadOnlyRecordProps {
  readonly stop: ReadableStop;
  readonly terms?: PaymentTerms;
}

export function ReadOnlyRecord({ stop, terms }: ReadOnlyRecordProps) {
  const { record: text, stops } = useText();
  const failure = stop.kind === 'anchor_failed' ? stop.reason : undefined;
  const [title, body] =
    failure === undefined
      ? [stops.unsupported, stops.unsupportedNext]
      : [text.notZkpay, text.contractProblems[failure] ?? text.contractUnknown];
  return (
    <Layout decoded={stop.decoded} terms={terms} failure={failure}>
      <Alert role="alert" variant="warning">
        <TriangleAlertIcon />
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription className="text-foreground">{body}</AlertDescription>
      </Alert>
    </Layout>
  );
}

interface UnreachableRecordProps {
  readonly terms: PaymentTerms;
  readonly retry: Retry;
}

export function UnreachableRecord({ terms, retry }: UnreachableRecordProps) {
  const { warnings: text } = useText();
  const { caip2, networkName } = terms.display;
  return (
    <Layout decoded={terms.decoded} terms={terms}>
      <NetworkDown caip2={caip2} networkName={networkName} retry={retry}>
        {text.networkDownNext}
      </NetworkDown>
    </Layout>
  );
}
