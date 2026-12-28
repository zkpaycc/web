import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { ShieldIcon } from 'lucide-react';
import type { ReactElement } from 'react';

export function OperationalWalletNote(): ReactElement {
  return (
    <Alert variant="info">
      <ShieldIcon />
      <AlertDescription>
        This wallet is your operational wallet for signing in and managing settings only. The
        address that receives your money can, and should, be a separate cold wallet or multisig.
      </AlertDescription>
    </Alert>
  );
}
