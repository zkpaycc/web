import { Button, Icon } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import { AskFirst } from '../components/AskFirst.tsx';

/** Asks first when a new API key would be lost. */
export function SignOutButton({ onSignOut }: { readonly onSignOut: () => void }): ReactElement {
  const { batches } = useUnsavedKeys();
  if (batches.length > 0) {
    return (
      <AskFirst
        label="Sign out"
        question="Sign out without your new API keys?"
        confirmLabel="Sign out"
        variant="quiet"
        onConfirm={onSignOut}
      >
        <p>You have not saved them yet, and nobody can show them to you again.</p>
      </AskFirst>
    );
  }
  return (
    <Button variant="quiet" fullWidth onClick={onSignOut}>
      <Icon name="logout" className="zk-icon--sm" />
      <span>Sign out</span>
    </Button>
  );
}
