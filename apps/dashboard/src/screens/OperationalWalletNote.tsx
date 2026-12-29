import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { ShieldIcon } from 'lucide-react';
import type { ReactElement } from 'react';

export function OperationalWalletNote(): ReactElement {
  return (
    <Alert variant="info">
      <ShieldIcon />
      <AlertDescription>
        You use this wallet to sign in and to change settings. Your money should go to another
        address, such as a hardware wallet or a multisig.
      </AlertDescription>
    </Alert>
  );
}
