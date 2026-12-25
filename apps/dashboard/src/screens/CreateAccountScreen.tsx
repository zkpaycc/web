import { Button, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { shortAddress } from '../accounts.ts';
import type { ApiClient } from '../api/client.ts';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Code } from '../components/values.tsx';
import { useAction } from '../hooks/use-action.ts';
import type { Session } from '../session/session.ts';
import { OperationalWalletNote } from './OperationalWalletNote.tsx';

export interface CreateAccountScreenProps {
  readonly client: ApiClient;
  readonly session: Session;
  readonly onCreated: () => Promise<void>;
}

export function CreateAccountScreen({
  client,
  session,
  onCreated,
}: CreateAccountScreenProps): ReactElement {
  const [name, setName] = useState('');
  const create = useAction(async () => {
    await client.post('/v2/merchants', { body: { display_name: name.trim() } });
    await onCreated();
  });
  return (
    <section className="zk-card zk-card--elevated zk-stack">
      <title>Create a merchant account - zkpay dashboard</title>
      <h1>Create merchant account</h1>
      <p>
        <Code>{shortAddress(session.address)}</Code> becomes the owner of the account. No other wallet
        can take its place later. If you lose it, you open a new account with a new wallet.
      </p>
      <OperationalWalletNote />
      <TextField
        label="Business or display name"
        value={name}
        onChange={setName}
        placeholder="Acme Goods"
      />
      <Button
        variant="primary"
        fullWidth
        busy={create.busy}
        disabled={name.trim() === ''}
        onClick={create.run}
      >
        Create merchant account
      </Button>
      <ErrorNotice message={create.error} />
      <p className="zk-field__hint">
        Were you invited to a team? Open the link of the invite instead. A wallet with its own account
        can&apos;t join another one. A Ledger behind a Solana wallet may not be able to sign the
        changes of an owner.
      </p>
    </section>
  );
}
