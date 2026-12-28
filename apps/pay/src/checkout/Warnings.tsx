import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { RecipientAddress } from '../components/RecipientAddress.tsx';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { PaymentTerms, VerifiedPayment } from '../pipeline.ts';
import { isClosedForNewPayments } from '../registry.ts';
import { hasSanctionsList, isSanctioned } from '../sanctions-check.ts';
import type { Retry } from '../use-verification.ts';

/** No answer means no warning, because a warning never blocks a payment. */
function useSanctionsWarning({ destination, display }: PaymentTerms): boolean {
  const { apiBaseUrl, fetchFn } = usePayEnvironment();
  const [isListed, setIsListed] = useState(false);
  const canAsk = Boolean(apiBaseUrl) && hasSanctionsList(display.caip2);

  useEffect(() => {
    if (!canAsk) return undefined;
    let isWanted = true;
    void isSanctioned(destination, fetchFn).then((answer) => {
      if (isWanted) setIsListed(answer);
    });
    return () => {
      isWanted = false;
    };
  }, [canAsk, destination, fetchFn]);

  return isListed;
}

interface RecipientWarningProps {
  readonly heading: string;
  readonly advice: string;
  readonly terms: PaymentTerms;
}

function RecipientWarning({ heading, advice, terms }: RecipientWarningProps) {
  const { warnings: text } = useText();
  return (
    <Alert role="alert" variant="destructive">
      <TriangleAlertIcon />
      <AlertTitle>{heading}</AlertTitle>
      <AlertDescription>
        <p>{advice}</p>
        <RecipientAddress terms={terms} label={text.recipientAddress} />
      </AlertDescription>
    </Alert>
  );
}

interface WarningsProps {
  readonly terms: PaymentTerms;
  readonly payment: VerifiedPayment | undefined;
  readonly isRetired: boolean;
  readonly retry: Retry;
}

export function Warnings({ terms, payment, isRetired, retry }: WarningsProps) {
  const { warnings: text } = useText();
  const { changeSource } = usePayEnvironment();
  const isListed = useSanctionsWarning(terms);
  const { caip2, networkName } = terms.display;
  const isNetworkDown = payment !== undefined && payment.rpcDegraded && payment.crossCheck.kind !== 'unchecked';

  return (
    <>
      {isListed ? (
        <RecipientWarning heading={text.sanctioned} advice={text.sanctionedNext} terms={terms} />
      ) : null}
      {isRetired ? <RecipientWarning heading={text.retired} advice={text.retiredNext} terms={terms} /> : null}
      {payment?.destinationCheck.status === 'refused' ? (
        <RecipientWarning heading={text.refused} advice={text.refusedNext} terms={terms} />
      ) : null}
      {isClosedForNewPayments(caip2) ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{text.closed}</AlertTitle>
          <AlertDescription>{text.closedNext}</AlertDescription>
        </Alert>
      ) : null}
      {isNetworkDown ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{text.networkDown(networkName)}</AlertTitle>
          <AlertActions>
            <Button
              variant="outline"
              size="sm"
              busy={retry.isRunning}
              onClick={() => {
                changeSource(caip2);
              }}
            >
              {text.changeSource}
            </Button>
          </AlertActions>
        </Alert>
      ) : null}
    </>
  );
}
