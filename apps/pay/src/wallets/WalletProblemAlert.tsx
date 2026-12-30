import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { TriangleAlertIcon } from 'lucide-react';
import { useText } from '../language.tsx';
import type { WalletProblem } from './wallet-problem.ts';

interface WalletProblemAlertProps {
  readonly problem: WalletProblem;
  readonly wallet: string;
  readonly networkName: string;
  readonly advice: string;
}

export function WalletProblemAlert({ problem: { kind, detail }, wallet, networkName, advice }: WalletProblemAlertProps) {
  const { wallet: text } = useText();
  const sentences: Readonly<Record<WalletProblem['kind'], string>> = {
    cancelled: text.cancelled(wallet),
    stayed: text.stayed(wallet, networkName),
    not_enough: text.notEnough(wallet),
    too_small: text.tooSmall,
    recipient_frozen: text.recipientFrozen,
    changed: text.changed,
    failed: advice,
  };
  return (
    <Alert role="alert" variant="warning">
      <TriangleAlertIcon />
      <AlertDescription>
        <p>{sentences[kind]}</p>
        {detail === undefined ? null : (
          <p className="text-muted-foreground">
            {text.walletSays(wallet)}: <bdi className="wrap-anywhere">{detail}</bdi>
          </p>
        )}
      </AlertDescription>
    </Alert>
  );
}
