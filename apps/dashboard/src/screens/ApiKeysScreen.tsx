import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { InfoIcon, KeyRoundIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { useUnsavedKeys } from '../account/unsaved-keys.tsx';
import type { ApiKey } from '../api/types.ts';
import { AskFirst } from '../components/AskFirst.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { createApiKey, type KeyScope } from '../owner-actions/actions.ts';
import { useLocation } from '../router.ts';

export default function ApiKeysScreen(): ReactElement {
  const { client, isOwner } = useAccount();
  const { testMode } = useLocation();
  const keys = useLoad('keys', (signal) => client.get('/v2/api-keys', { signal }));
  const prefix = testMode ? 'zk_test_' : 'zk_live_';
  return (
    <Page
      title={`API keys, ${testMode ? 'test' : 'live'} mode`}
      intro="Scoped server keys for creating and reading payments without exposing your owner wallet."
    >
      <Alert variant="info">
        <InfoIcon />
        <AlertDescription>
          <p>
            A <code className="font-mono text-xs">zk_test_</code> key reaches only testnet payments,
            and a <code className="font-mono text-xs">zk_live_</code> key only real ones. No key can
            change your addresses, endpoints, team or keys. Never put the private key of your owner
            wallet on a server.
          </p>
        </AlertDescription>
      </Alert>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Create {testMode ? 'a test' : 'a live'} key</CardTitle>
            <CardDescription>
              The full secret is shown once right after you sign with your owner wallet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <KeyForm testMode={testMode} onCreated={keys.reload} />
          </CardContent>
        </Card>
      ) : (
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>Only the owner can create and revoke keys.</AlertDescription>
        </Alert>
      )}

      <Loaded loading={keys}>
        {({ data }) => {
          const visible = data.filter(({ test_mode: isTest }) => isTest === testMode);
          return (
            <Table
              caption="Your API keys, the newest first"
              columns={['Name', 'Starts with', 'Can', 'Created', 'Last used', 'State']}
              empty="No keys yet."
              emptyHint="Create a scoped key above to integrate zkpay with your backend."
              emptyIcon={<KeyRoundIcon />}
              mobileCards={visible.map((key) => (
                <KeyCard key={key.id} apiKey={key} prefix={prefix} onRevoked={keys.reload} />
              ))}
            >
              {visible.map((key) => (
                <KeyRow key={key.id} apiKey={key} prefix={prefix} onRevoked={keys.reload} />
              ))}
            </Table>
          );
        }}
      </Loaded>
    </Page>
  );
}

const ABILITIES: Readonly<Record<string, readonly KeyScope[]>> = {
  'Create and read payments': ['payments:read', 'payments:write'],
  'Only read payments': ['payments:read'],
};

const [MOST_ABLE = ''] = Object.keys(ABILITIES);

const SCOPE_LABELS: Readonly<Record<string, string>> = {
  'payments:read': 'Read payments',
  'payments:write': 'Create payments',
};

function formatScopes(scopes: readonly string[]): string {
  return scopes.map((scope) => SCOPE_LABELS[scope] ?? scope).join(', ');
}

interface KeyFormProps {
  readonly testMode: boolean;
  readonly onCreated: () => Promise<void>;
}

function KeyForm({ testMode, onCreated }: KeyFormProps): ReactElement {
  const { client, signAsOwner } = useAccount();
  const { keep } = useUnsavedKeys();
  const [name, setName] = useState('Backend server');
  const [ability, setAbility] = useState(MOST_ABLE);
  const create = useAction(async () => {
    const action = createApiKey({ name, scopes: ABILITIES[ability] ?? [], testMode });
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    try {
      const { name: savedName, scopes, test_mode } = action.params;
      keep([
        await client.post('/v2/api-keys', {
          body: { name: savedName, scopes: [...scopes], test_mode, ...signature },
        }),
      ]);
    } finally {
      // A key whose answer was lost shows up in the list, where the owner can revoke it.
      await onCreated();
    }
  });
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        create.run();
      }}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField label="Name" value={name} onValueChange={setName} />
        <SelectField
          label="What it can do"
          value={ability}
          options={Object.keys(ABILITIES).map((label) => ({ value: label, label }))}
          onValueChange={setAbility}
        />
      </div>
      <div>
        <Button type="submit" busy={create.busy} disabled={name.trim() === ''}>
          Create {testMode ? 'a test' : 'a live'} key with one signature
        </Button>
      </div>
      <ErrorNotice message={create.error} />
    </form>
  );
}

interface KeyRowProps {
  readonly apiKey: ApiKey;
  readonly prefix: string;
  readonly onRevoked: () => Promise<void>;
}

function KeyRow({ apiKey, prefix, onRevoked }: KeyRowProps): ReactElement {
  const { client, isOwner } = useAccount();
  const { id, name, scopes, last_used_at: lastUsed, revoked_at: revoked } = apiKey;
  const revoke = useAction(async () => {
    await client.delete('/v2/api-keys/{id}', { path: { id } });
    await onRevoked();
  });
  return (
    <TableRow>
      <TableCell className="font-medium">{name}</TableCell>
      <TableCell>
        <Code>{`${prefix}${apiKey.prefix}`}</Code>
      </TableCell>
      <TableCell>{formatScopes(scopes)}</TableCell>
      <TableCell className="text-muted-foreground">
        <Time at={apiKey.created_at} />
      </TableCell>
      <TableCell className="text-muted-foreground">
        {lastUsed === null ? 'Never' : <Time at={lastUsed} />}
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={revoked === null ? 'success' : 'default'}>
            {revoked === null ? 'Active' : 'Revoked'}
          </Badge>
          {isOwner && revoked === null ? (
            <AskFirst
              label="Revoke"
              question={`Revoke "${name}"?`}
              confirmLabel="Revoke it"
              busy={revoke.busy}
              onConfirm={revoke.run}
            >
              <p>
                Every server that uses this key stops working with zkpay at once. This can&apos;t be
                undone.
              </p>
            </AskFirst>
          ) : null}
        </div>
        <ErrorNotice message={revoke.error} />
      </TableCell>
    </TableRow>
  );
}

function KeyCard({ apiKey, prefix, onRevoked }: KeyRowProps): ReactElement {
  const { client, isOwner } = useAccount();
  const { id, name, scopes, last_used_at: lastUsed, revoked_at: revoked } = apiKey;
  const revoke = useAction(async () => {
    await client.delete('/v2/api-keys/{id}', { path: { id } });
    await onRevoked();
  });
  return (
    <Card size="sm" role="listitem">
      <CardContent className="gap-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold">{name}</span>
          <Badge variant={revoked === null ? 'success' : 'default'}>
            {revoked === null ? 'Active' : 'Revoked'}
          </Badge>
        </div>
        <div>
          <Code>{`${prefix}${apiKey.prefix}`}</Code>
        </div>
        <div className="grid grid-cols-2 gap-2 border-t pt-2 text-muted-foreground">
          <div>
            <span className="block">Can</span>
            <span className="text-foreground">{formatScopes(scopes)}</span>
          </div>
          <div>
            <span className="block">Last used</span>
            <span className="text-foreground">
              {lastUsed === null ? 'Never' : <Time at={lastUsed} />}
            </span>
          </div>
          <div className="col-span-2">
            <span>Created: </span>
            <Time at={apiKey.created_at} />
          </div>
        </div>
        {isOwner && revoked === null ? (
          <div className="flex flex-col items-start gap-2 border-t pt-2">
            <AskFirst
              label="Revoke"
              question={`Revoke "${name}"?`}
              confirmLabel="Revoke it"
              busy={revoke.busy}
              onConfirm={revoke.run}
            >
              <p>
                Every server that uses this key stops working with zkpay at once. This can&apos;t be
                undone.
              </p>
            </AskFirst>
            <ErrorNotice message={revoke.error} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
