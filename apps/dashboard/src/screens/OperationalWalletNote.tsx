import { Banner } from '@zkpay/ui';
import type { ReactElement } from 'react';

export function OperationalWalletNote(): ReactElement {
  return (
    <Banner tone="info" icon="wallet" surface="trust">
      This wallet is your operational wallet for signing in and managing settings only. The address
      that receives your money can, and should, be a separate cold wallet or multisig.
    </Banner>
  );
}
