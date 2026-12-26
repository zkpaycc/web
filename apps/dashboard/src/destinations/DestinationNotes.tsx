import { Link } from '@zkpay/ui';
import type { ReactElement } from 'react';

export const NEW_LINKS_ONLY =
  'Changing this later only affects new payment links. Links you already shared always pay the address they were created with.';

export function DestinationGuideLink(): ReactElement {
  return (
    <p className="zk-field__hint">
      Using an exchange deposit address?{' '}
      <Link href="https://docs.zkpay.cc/destinations" external>
        Read the destination compatibility guide
      </Link>
      .
    </p>
  );
}
