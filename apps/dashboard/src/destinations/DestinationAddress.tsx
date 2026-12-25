import { AddressBlock } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { addressOf } from '../accounts.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { familyName } from '../families.ts';
import type { CheckedDestination } from './check-destinations.ts';

const STAFF_NOTE =
  "Your wallet isn't the owner's, so this page can't confirm the address for you. Ask the owner if it is right.";

export interface DestinationAddressProps extends CheckedDestination {
  readonly label: string;
}

/** Shows an address as the owner's only when the owner's signature was checked. */
export function DestinationAddress({
  destination,
  proof,
  label,
}: DestinationAddressProps): ReactElement {
  if (proof.status === 'refused' || proof.status === 'unchecked') {
    return <ErrorNotice message={proof.reason} />;
  }
  const { family, destination: account } = destination;
  const shown = {
    label,
    address: addressOf(account),
    networkName: familyName(family),
    caseSensitive: family === 'solana',
  };
  return proof.status === 'confirmed' ? (
    <AddressBlock {...shown} variant="checked" />
  ) : (
    <AddressBlock {...shown} variant="unchecked" uncheckedNote={STAFF_NOTE} />
  );
}
