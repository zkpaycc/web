import { Button, CopyButton, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { WebhookEndpoint } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DoneNotice } from '../components/DoneNotice.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code } from '../components/values.tsx';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { addWebhookEndpoint } from '../owner-actions/actions.ts';
import { EndpointHealth } from '../webhooks/EndpointHealth.tsx';
import { PingButton } from '../webhooks/PingButton.tsx';
import { endpointState, webhookSnippet, wordsForNewEndpoint } from '../webhooks/wording.ts';

export default function WebhooksScreen(): ReactElement {
  const { client, isOwner, merchant } = useAccount();
  const [added, setAdded] = useState<WebhookEndpoint>();
  const endpoints = useLoad('endpoints', (signal) =>
    client.get('/v2/webhook-endpoints', { signal }),
  );
  return (
    <>
      <Page title="Webhooks" intro="zkpay tells your server about every payment. The same endpoints get test and live events.">
        <p>
          Your account id is <Code>{merchant.id}</Code>. Pass it to verifyWebhook as expectedMerchantId
          before you add an endpoint. Without it your server refuses the test ping, and the endpoint
          gets no events.
        </p>
        <div>
          <CopyButton value={merchant.id} label="Copy account id" />
        </div>
        {isOwner ? (
          <EndpointForm
            onAdded={(endpoint) => {
              setAdded(endpoint);
              return endpoints.reload();
            }}
          />
        ) : (
          <p className="zk-field__hint">Only the owner can add and test endpoints.</p>
        )}
        <DoneNotice>{added === undefined ? undefined : wordsForNewEndpoint(added)}</DoneNotice>
        <Loaded loading={endpoints}>{({ data }) => <EndpointTable endpoints={data} />}</Loaded>
        <p className="zk-field__hint">
          Ship goods on a webhook or on your own chain reads, never on the checkout&apos;s completed
          event.
        </p>
      </Page>
      <VerifyingWebhooks merchantId={merchant.id} />
    </>
  );
}

function EndpointForm({
  onAdded,
}: {
  readonly onAdded: (endpoint: WebhookEndpoint) => Promise<void>;
}): ReactElement {
  const { client, signAsOwner } = useAccount();
  const [url, setUrl] = useState('');
  const add = useAction(async () => {
    const action = addWebhookEndpoint(url);
    const signature = await signAsOwner(action);
    if (signature === undefined) return;
    const endpoint = await client.post('/v2/webhook-endpoints', {
      body: { ...action.params, ...signature },
    });
    setUrl('');
    await onAdded(endpoint);
  });
  return (
    <form
      className="zk-inline-form"
      onSubmit={(event) => {
        event.preventDefault();
        add.run();
      }}
    >
      <TextField
        label="HTTPS address of your endpoint"
        kind="url"
        value={url}
        onChange={setUrl}
        placeholder="https://api.example.com/webhooks/zkpay"
      />
      <Button variant="primary" type="submit" busy={add.busy} disabled={url.trim() === ''}>
        Add it with one signature
      </Button>
      <ErrorNotice message={add.error} />
    </form>
  );
}

function EndpointTable({
  endpoints,
}: {
  readonly endpoints: readonly WebhookEndpoint[];
}): ReactElement {
  const { isOwner } = useAccount();
  return (
    <>
      {endpoints.map((endpoint) => (
        <EndpointHealth key={endpoint.id} endpoint={endpoint} />
      ))}
      <Table
        caption="Your webhook endpoints"
        columns={['Address', 'State', 'Events', 'Version', 'Test']}
        empty="No endpoints yet."
      >
        {endpoints.map((endpoint) => (
          <tr key={endpoint.id}>
            <td>
              <AppLink to="webhook" id={endpoint.id}>
                <Code>{endpoint.url}</Code>
              </AppLink>
            </td>
            <td>{endpointState(endpoint)}</td>
            <td>{endpoint.types?.join(', ') ?? 'Every type'}</td>
            <td>{endpoint.envelope_version}</td>
            <td>{isOwner ? <PingButton endpoint={endpoint} /> : null}</td>
          </tr>
        ))}
      </Table>
    </>
  );
}

function VerifyingWebhooks({ merchantId }: { readonly merchantId: string }): ReactElement {
  const snippet = webhookSnippet(merchantId);
  return (
    <section className="zk-card zk-stack">
      <h2>Check every webhook</h2>
      <p>
        Check that the payment id in the event is one you created. The signature proves zkpay sent it;
        only your check proves it&apos;s yours.
      </p>
      <pre className="zk-mono">{snippet}</pre>
      <div>
        <CopyButton value={snippet} label="Copy this code" />
      </div>
    </section>
  );
}
