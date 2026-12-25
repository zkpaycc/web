import { Button, TextField } from '@zkpay/ui';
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
      className="zk-stack zk-stack--sm"
      onSubmit={(event) => {
        event.preventDefault();
        save.run();
      }}
    >
      <TextField
        label={label}
        kind="address"
        value={address}
        onChange={setAddress}
        hint={NEW_LINKS_ONLY}
      />
      <DestinationGuideLink />
      <div>
        <Button variant="primary" type="submit" busy={save.busy} disabled={address.trim() === ''}>
          {submitLabel}
        </Button>
      </div>
      <ErrorNotice message={save.error} />
    </form>
  );
}
