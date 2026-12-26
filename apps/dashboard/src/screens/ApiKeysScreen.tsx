import { Banner, Button, SelectField, TextField } from '@zkpay/ui';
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
    <Page title={`API keys, ${testMode ? 'test' : 'live'} mode`}>
      <Banner tone="info" icon="info">
        A <code>zk_test_</code> key reaches only testnet payments, and a <code>zk_live_</code> key only
        real ones. No key can change your addresses, endpoints, team or keys. Never put the private key
        of your owner wallet on a server.
      </Banner>
      {isOwner ? (
        <KeyForm testMode={testMode} onCreated={keys.reload} />
      ) : (
        <p className="zk-field__hint">Only the owner can create and revoke keys.</p>
      )}
      <Loaded loading={keys}>
        {({ data }) => (
          <Table
            caption="Your API keys, the newest first"
            columns={['Name', 'Starts with', 'Can', 'Created', 'Last used', 'State']}
            empty="No keys yet."
          >
            {data
              .filter(({ test_mode: isTest }) => isTest === testMode)
              .map((key) => (
                <KeyRow key={key.id} apiKey={key} prefix={prefix} onRevoked={keys.reload} />
              ))}
          </Table>
        )}
      </Loaded>
    </Page>
  );
}

const ABILITIES: Readonly<Record<string, readonly KeyScope[]>> = {
  'Create and read payments': ['payments:read', 'payments:write'],
  'Only read payments': ['payments:read'],
};

const [MOST_ABLE = ''] = Object.keys(ABILITIES);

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
      className="zk-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        create.run();
      }}
    >
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="What it can do"
        value={ability}
        options={Object.keys(ABILITIES).map((label) => ({ value: label, label }))}
        onChange={setAbility}
      />
      <Button variant="primary" type="submit" busy={create.busy} disabled={name.trim() === ''}>
        Create {testMode ? 'a test' : 'a live'} key with one signature
      </Button>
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
    <tr>
      <td>{name}</td>
      <td>
        <Code>{`${prefix}${apiKey.prefix}`}</Code>
      </td>
      <td>{scopes.join(', ')}</td>
      <td>
        <Time at={apiKey.created_at} />
      </td>
      <td>{lastUsed === null ? 'Never' : <Time at={lastUsed} />}</td>
      <td>
        {revoked === null ? 'Active' : 'Revoked'}
        {isOwner && revoked === null ? (
          <AskFirst
            label="Revoke"
            question={`Revoke "${name}"?`}
            confirmLabel="Revoke it"
            busy={revoke.busy}
            onConfirm={revoke.run}
          >
            <p>Every server that uses this key stops working with zkpay at once. This can&apos;t be undone.</p>
          </AskFirst>
        ) : null}
        <ErrorNotice message={revoke.error} />
      </td>
    </tr>
  );
}
