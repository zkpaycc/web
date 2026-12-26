import { AddressBlock } from '@zkpay/ui/payment/address-block';
import type { ReactNode } from 'react';
import type { PaymentTerms } from '../pipeline.ts';

interface RecipientAddressProps {
  readonly terms: PaymentTerms;
  readonly label: string;
  readonly children?: ReactNode;
}

/** Without a copy button, because nobody should send money straight to this address. */
export function RecipientAddress({ terms, label, children }: RecipientAddressProps) {
  const { destination, display, caseSensitive } = terms;
  return (
    <AddressBlock
      label={label}
      address={destination}
      network={display.networkName}
      caseSensitive={caseSensitive}
      copyable={false}
    >
      {children}
    </AddressBlock>
  );
}
