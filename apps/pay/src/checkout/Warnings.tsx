import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import { isClosedForNewPayments } from '../registry.ts';
import { hasSanctionsList, isSanctioned } from '../sanctions-check.ts';
import type { Retry } from '../use-verification.ts';

/** No answer means no warning, because a warning never blocks a payment. */
function useSanctionsWarning({ destination, display }: VerifiedPayment): boolean {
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
  readonly payment: VerifiedPayment;
}

/** Without a copy button, because nobody should send money straight to this address. */
function RecipientWarning({ heading, advice, payment }: RecipientWarningProps) {
  const { warnings: text } = useText();
  return (
    <Alert role="alert" variant="destructive">
      <TriangleAlertIcon />
      <AlertTitle>{heading}</AlertTitle>
      <AlertDescription className="text-foreground">
        <p>{advice}</p>
        <AddressBlock
          label={text.recipientAddress}
          address={payment.destination}
          network={payment.display.networkName}
          caseSensitive={payment.caseSensitive}
          copyable={false}
        />
      </AlertDescription>
    </Alert>
  );
}

interface WarningsProps {
  readonly payment: VerifiedPayment;
  readonly isRetired: boolean;
  readonly retry: Retry;
}

export function Warnings({ payment, isRetired, retry }: WarningsProps) {
  const { warnings: text } = useText();
  const { changeSource } = usePayEnvironment();
  const isListed = useSanctionsWarning(payment);
  const { caip2, networkName } = payment.display;
  const isNetworkDown = payment.rpcDegraded && payment.crossCheck.kind !== 'unchecked';

  return (
    <>
      {isListed ? (
        <RecipientWarning heading={text.sanctioned} advice={text.sanctionedNext} payment={payment} />
      ) : null}
      {isRetired ? <RecipientWarning heading={text.retired} advice={text.retiredNext} payment={payment} /> : null}
      {payment.destinationCheck.status === 'refused' ? (
        <RecipientWarning heading={text.refused} advice={text.refusedNext} payment={payment} />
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
