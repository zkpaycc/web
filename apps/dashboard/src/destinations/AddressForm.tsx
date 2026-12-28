import { Button } from '@zkpay/ui/components/button';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
import { useState, type ReactElement } from 'react';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { useAction } from '../hooks/use-action.ts';
import { DestinationGuideLink, NEW_LINKS_ONLY } from './DestinationNotes.tsx';

export interface AddressFormProps {
  readonly label: string;
  readonly submitLabel: string;
  readonly onSubmit: (address: string) => Promise<void>;
}

export function AddressForm({ label, submitLabel, onSubmit }: AddressFormProps): ReactElement {
  const [address, setAddress] = useState('');
  const save = useAction(() => onSubmit(address));
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        save.run();
      }}
    >
      <FieldGroup className="gap-3">
        <TextField
          label={label}
          kind="code"
          value={address}
          onValueChange={setAddress}
          hint={NEW_LINKS_ONLY}
        />
        <DestinationGuideLink />
        <div>
          <Button type="submit" busy={save.busy} disabled={address.trim() === ''}>
            {submitLabel}
          </Button>
        </div>
        <ErrorNotice message={save.error} />
      </FieldGroup>
    </form>
  );
}
