import { ExternalLink } from '@zkpay/ui/components/link';
import type { ReactElement } from 'react';

export const NEW_LINKS_ONLY =
  'Changing this later only affects new payment links. Links you already shared always pay the address they were created with.';

export function DestinationGuideLink(): ReactElement {
  return (
    <p className="text-sm text-pretty text-muted-foreground">
      Using an exchange deposit address?{' '}
      <ExternalLink href="https://docs.zkpay.cc/destinations">
        Read the destination compatibility guide
      </ExternalLink>
      .
    </p>
  );
}
