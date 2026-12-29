import { Alert, AlertActions, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { AddressBlock } from '@zkpay/ui/payment/address-block';
import { InfoIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { addressOf } from '../accounts.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { familyName } from '../families.ts';
import type { CheckedDestination } from './check-destinations.ts';

const STAFF_NOTE =
  "Your wallet isn't the owner's, so this page can't confirm the address for you. Ask the owner if it is right.";

export interface DestinationAddressProps extends CheckedDestination {
  readonly label: string;
  readonly copyable?: boolean;
}

export function DestinationAddress({
  destination,
  proof,
  label,
  copyable = true,
}: DestinationAddressProps): ReactElement {
  const [isRevealed, setIsRevealed] = useState(false);

  if (proof.status === 'refused' || proof.status === 'unchecked') {
    return <ErrorNotice message={proof.reason} />;
  }
  const { family, destination: account } = destination;
  const place = familyName(family);
  const shownAddress = addressOf(account);

  if (proof.status === 'confirmed') {
    return (
      <AddressBlock
        label={label}
        address={shownAddress}
        network={place}
        caseSensitive={family === 'solana'}
        copyable={copyable}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Alert variant="warning">
        <InfoIcon />
        <AlertDescription>{STAFF_NOTE}</AlertDescription>
        {isRevealed ? null : (
          <AlertActions>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setIsRevealed(true);
              }}
            >
              Show the address anyway
            </Button>
          </AlertActions>
        )}
      </Alert>
      {isRevealed ? (
        <AddressBlock
          label={label}
          address={shownAddress}
          network={place}
          caseSensitive={family === 'solana'}
          copyable={copyable}
        />
      ) : null}
    </div>
  );
}
