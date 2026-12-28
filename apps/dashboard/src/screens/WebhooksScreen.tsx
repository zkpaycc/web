import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { InfoIcon, WebhookIcon } from 'lucide-react';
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
    <Page
      title="Webhooks"
      intro="zkpay tells your server about every payment. The same endpoints get test and live events."
    >
      <Card>
        <CardHeader>
          <CardTitle>Account ID</CardTitle>
          <CardDescription>
            Pass your account id to <code className="font-mono text-xs">verifyWebhook</code> as{' '}
            <code className="font-mono text-xs">expectedMerchantId</code> before you add an
            endpoint. Without it your server refuses the test ping, and the endpoint gets no events.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted px-4 py-3">
            <Code long>{merchant.id}</Code>
            <CopyButton value={merchant.id} label="Copy account id" size="sm" />
          </div>
        </CardContent>
      </Card>

      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>Add a webhook endpoint</CardTitle>
            <CardDescription>
              Use an HTTPS URL. We send a signed test ping before enabling deliveries.
            </CardDescription>
          </CardHeader>
          <CardContent className="gap-4">
            <EndpointForm
              onAdded={(endpoint) => {
                setAdded(endpoint);
                return endpoints.reload();
              }}
            />
            <DoneNotice>{added === undefined ? undefined : wordsForNewEndpoint(added)}</DoneNotice>
          </CardContent>
        </Card>
      ) : (
        <Alert variant="info">
          <InfoIcon />
          <AlertDescription>Only the owner can add and test endpoints.</AlertDescription>
        </Alert>
      )}

      <Loaded loading={endpoints}>{({ data }) => <EndpointTable endpoints={data} />}</Loaded>

      <p className="text-sm text-pretty text-muted-foreground">
        Ship goods on a webhook or on your own chain reads, never on the checkout&apos;s completed
        event.
      </p>

      <VerifyingWebhooks merchantId={merchant.id} />
    </Page>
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
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        add.run();
      }}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextField
          label="HTTPS address of your endpoint"
          kind="url"
          className="flex-1"
          value={url}
          onValueChange={setUrl}
          placeholder="https://api.example.com/webhooks/zkpay"
        />
        <Button type="submit" busy={add.busy} disabled={url.trim() === ''}>
          Add it with one signature
        </Button>
      </div>
      <ErrorNotice message={add.error} />
    </form>
  );
}

function stateBadgeVariant(status: string): 'success' | 'warning' | 'destructive' | 'default' {
  if (status === 'active') return 'success';
  if (status === 'failing') return 'warning';
  if (status === 'disabled') return 'destructive';
  return 'default';
}

function EndpointTable({
  endpoints,
}: {
  readonly endpoints: readonly WebhookEndpoint[];
}): ReactElement {
  const { isOwner } = useAccount();
  return (
    <div className="flex flex-col gap-4">
      {endpoints.map((endpoint) => (
        <EndpointHealth key={endpoint.id} endpoint={endpoint} />
      ))}
      <Table
        caption="Your webhook endpoints"
        columns={['Address', 'State', 'Events', 'Version', 'Test']}
        empty="No endpoints yet."
        emptyHint="Add your first HTTPS endpoint above to receive signed payment notifications."
        emptyIcon={<WebhookIcon />}
        mobileCards={endpoints.map((endpoint) => (
          <Card key={endpoint.id} size="sm" role="listitem">
            <CardContent className="gap-3 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <AppLink to="webhook" id={endpoint.id} standalone className="inline-flex min-h-11 items-center break-all">
                  <Code long>{endpoint.url}</Code>
                </AppLink>
                <Badge variant={stateBadgeVariant(endpoint.status)}>
                  {endpointState(endpoint)}
                </Badge>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2 text-muted-foreground">
                <span>{endpoint.types?.join(', ') ?? 'Every type'}</span>
                <span>v{endpoint.envelope_version}</span>
              </div>
              {isOwner ? (
                <div className="border-t pt-2">
                  <PingButton endpoint={endpoint} />
                </div>
              ) : null}
            </CardContent>
          </Card>
        ))}
      >
        {endpoints.map((endpoint) => (
          <TableRow key={endpoint.id}>
            <TableCell>
              <AppLink to="webhook" id={endpoint.id} standalone>
                <Code long>{endpoint.url}</Code>
              </AppLink>
            </TableCell>
            <TableCell>
              <Badge variant={stateBadgeVariant(endpoint.status)}>{endpointState(endpoint)}</Badge>
            </TableCell>
            <TableCell>{endpoint.types?.join(', ') ?? 'Every type'}</TableCell>
            <TableCell className="tabular-nums">{endpoint.envelope_version}</TableCell>
            <TableCell>{isOwner ? <PingButton endpoint={endpoint} /> : null}</TableCell>
          </TableRow>
        ))}
      </Table>
    </div>
  );
}

function VerifyingWebhooks({ merchantId }: { readonly merchantId: string }): ReactElement {
  const snippet = webhookSnippet(merchantId);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Check every webhook</CardTitle>
        <CardDescription>
          Check that the payment id in the event is one you created. The signature proves zkpay sent
          it; only your check proves it&apos;s yours.
        </CardDescription>
      </CardHeader>
      <CardContent className="gap-4">
        <pre
          dir="ltr"
          translate="no"
          tabIndex={0}
          className="overflow-x-auto rounded-xl border bg-muted p-4 font-mono text-xs/relaxed text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          {snippet}
        </pre>
        <div>
          <CopyButton value={snippet} label="Copy this code" size="sm" />
        </div>
      </CardContent>
    </Card>
  );
}
