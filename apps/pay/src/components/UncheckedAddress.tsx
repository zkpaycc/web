import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { ShieldAlertIcon } from 'lucide-react';
import { useText } from '../language.tsx';
import type { VerifiedPayment } from '../pipeline.ts';
import type { Retry } from '../use-verification.ts';
import { NetworkActions } from './NetworkDown.tsx';

export interface AddressGate {
  readonly retry: Retry;
  readonly onReveal: () => void;
}

interface UncheckedAddressProps {
  readonly payment: VerifiedPayment;
  readonly gate?: AddressGate | undefined;
}

export function UncheckedAddress({ payment: { crossCheck, display }, gate }: UncheckedAddressProps) {
  const { address: text } = useText();
  if (crossCheck.kind !== 'unchecked') return null;
  const reason = text.uncheckedBecause[crossCheck.reason](display.networkName);
  return (
    <Alert role={gate === undefined ? undefined : 'alert'} variant="warning">
      <ShieldAlertIcon />
      <AlertTitle>{text.unchecked}</AlertTitle>
      <AlertDescription className="text-foreground">{reason}</AlertDescription>
      {gate === undefined ? null : (
        <AlertActions>
          <NetworkActions caip2={display.caip2} problem={`${text.unchecked}. ${reason}`} retry={gate.retry} />
          <Button variant="outline" onClick={gate.onReveal}>
            {text.showAnyway}
          </Button>
        </AlertActions>
      )}
    </Alert>
  );
}
