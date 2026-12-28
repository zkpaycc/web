import { Button } from '@zkpay/ui/components/button';
import { LogOutIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import { AskFirst } from '../components/AskFirst.tsx';

export function SignOutButton({ onSignOut }: { readonly onSignOut: () => void }): ReactElement {
  const { batches } = useUnsavedKeys();
  if (batches.length > 0) {
    return (
      <AskFirst
        label="Sign out"
        question="Sign out without your new API keys?"
        confirmLabel="Sign out"
        variant="ghost"
        size="sm"
        className="w-full justify-start"
        onConfirm={onSignOut}
      >
        <p>You have not saved them yet, and nobody can show them to you again.</p>
      </AskFirst>
    );
  }
  return (
    <Button variant="ghost" size="sm" className="w-full justify-start" onClick={onSignOut}>
      <LogOutIcon />
      <span>Sign out</span>
    </Button>
  );
}
