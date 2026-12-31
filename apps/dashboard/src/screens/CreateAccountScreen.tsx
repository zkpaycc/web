import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { FieldGroup } from '@zkpay/ui/components/field';
import { TextField } from '@zkpay/ui/components/text-field';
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
    <Card className="rounded-2xl shadow-stage">
      <title>Create a merchant account - zkpay dashboard</title>
      <CardHeader>
        <CardTitle render={<h1 className="text-2xl font-semibold tracking-tight" />}>
          Create merchant account
        </CardTitle>
        <CardDescription>
          <Code>{shortAddress(session.address)}</Code> becomes the owner of the account. No other
          wallet can take its place later. If you lose it, you open a new account with a new wallet.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <OperationalWalletNote />
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() !== '') create.run();
          }}
        >
          <FieldGroup>
            <TextField
              label="Business or display name"
              value={name}
              onValueChange={setName}
              placeholder="Acme Goods"
            />
            <Button
              type="submit"
              className="w-full"
              busy={create.busy}
              disabled={name.trim() === ''}
            >
              Create merchant account
            </Button>
          </FieldGroup>
        </form>
        <ErrorNotice message={create.error} />
        <p className="text-xs text-pretty text-muted-foreground">
          Were you invited to a team? Open the link of the invite instead. A wallet with its own
          account can&apos;t join another one. A Ledger behind a Solana wallet may not be able to
          sign the changes of an owner.
        </p>
      </CardContent>
    </Card>
  );
}
