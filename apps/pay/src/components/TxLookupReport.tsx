import { Alert, AlertActions, AlertDescription, AlertTitle, type AlertVariant } from '@zkpay/ui/components/alert';
import { CopyValue } from '@zkpay/ui/components/copy-value';
import { ExternalLink } from '@zkpay/ui/components/link';
import { Spinner } from '@zkpay/ui/components/spinner';
import { useSpoken } from '@zkpay/ui/components/ui-provider';
import { isPaymentStatus } from '@zkpay/ui/lib/payment-status';
import { CircleCheckIcon, CircleXIcon, ClockIcon, TriangleAlertIcon, type LucideIcon } from 'lucide-react';
import { useLanguage, type Language } from '../language.tsx';
import type { TxLookupResult } from '../tx-lookup.ts';
import type { TxLookup } from '../use-tx-lookup.ts';

interface Look {
  readonly variant: AlertVariant;
  readonly Icon: LucideIcon;
}

const WARNING: Look = { variant: 'warning', Icon: TriangleAlertIcon };
const LOOKS: Readonly<Partial<Record<TxLookupResult['status'], Look>>> = {
  matched: { variant: 'success', Icon: CircleCheckIcon },
  failed: { variant: 'destructive', Icon: CircleXIcon },
  pending: { variant: 'info', Icon: ClockIcon },
};

const explain = ({ explanation }: TxLookupResult, language: Language): string =>
  explanation.map((say) => say(language)).join(' ');

function Answer({ result }: { readonly result: TxLookupResult }) {
  const language = useLanguage();
  const { lookup: text, status: statusText } = language.text;
  const { status, headline, paymentAddress, apiEnrichment, explorerTxUrl } = result;
  const { variant, Icon } = LOOKS[status] ?? WARNING;
  return (
    <Alert variant={variant} data-testid="tx-lookup-result" data-tx-status={status}>
      <Icon />
      <AlertTitle>{headline(language)}</AlertTitle>
      <AlertDescription className="text-foreground">
        <p>{explain(result, language)}</p>
        {paymentAddress === undefined ? null : (
          <p>
            {text.paymentAddress}: <CopyValue className="break-all">{paymentAddress}</CopyValue>
          </p>
        )}
        {apiEnrichment === undefined ? null : (
          <p data-source="api" className="text-muted-foreground">
            {text.knownRef} <CopyValue>{apiEnrichment.paymentRef}</CopyValue>, {text.knownStatus}:{' '}
            {isPaymentStatus(apiEnrichment.status) ? statusText.names[apiEnrichment.status] : apiEnrichment.status}
          </p>
        )}
      </AlertDescription>
      {explorerTxUrl === undefined ? null : (
        <AlertActions>
          <ExternalLink standalone href={explorerTxUrl}>
            {text.openExplorer}
          </ExternalLink>
        </AlertActions>
      )}
    </Alert>
  );
}

/** In a dialog this has to be inside its content, or no screen reader says it. */
export function TxLookupReport({ lookup: { isLooking, result } }: { readonly lookup: TxLookup }) {
  const language = useLanguage();
  const { looking } = language.text.lookup;
  const answer = result === null ? undefined : `${result.headline(language)}. ${explain(result, language)}`;
  useSpoken(isLooking ? looking : answer);

  if (isLooking) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner /> {looking}
      </p>
    );
  }
  return result === null ? null : <Answer result={result} />;
}
