import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { ArrowLeftIcon, RotateCwIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { shortAddress } from '../accounts.ts';
import type { PaymentEvent, WebhookEndpoint } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Facts } from '../components/Facts.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { networkOf } from '../payments/payment-id.ts';
import { useLocation } from '../router.ts';
import { EndpointHealth } from '../webhooks/EndpointHealth.tsx';
import { PingButton } from '../webhooks/PingButton.tsx';
import { endpointState, wordsForDelivery } from '../webhooks/wording.ts';
import { NotFoundScreen } from './NotFoundScreen.tsx';

export default function WebhookScreen(): ReactElement {
  const { client } = useAccount();
  const { id } = useLocation();
  const loading = useLoad(id, async (signal) => {
    const { data } = await client.get('/v2/webhook-endpoints', { signal });
    return { endpoint: data.find((one) => one.id === id) };
  });
  return (
    <Loaded loading={loading}>
      {({ endpoint }) =>
        endpoint === undefined ? <NotFoundScreen /> : <EndpointDetail endpoint={endpoint} />
      }
    </Loaded>
  );
}

function EndpointDetail({ endpoint }: { readonly endpoint: WebhookEndpoint }): ReactElement {
  const { client, isOwner } = useAccount();
  const { query } = useLocation();
  const { id, url, types } = endpoint;
  const cursor = query.get('cursor') ?? undefined;
  const events = useLoad(cursor ?? '', (signal) =>
    client.get('/v2/events', { query: { endpoint: id, cursor }, signal }),
  );
  return (
    <Page
      title="Webhook endpoint"
      breadcrumb={
        <AppLink
          to="webhooks"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Back to Webhooks</span>
        </AppLink>
      }
      action={isOwner ? <PingButton endpoint={endpoint} /> : undefined}
    >
      <EndpointHealth endpoint={endpoint} />
      <Card>
        <CardHeader>
          <CardTitle>Endpoint details</CardTitle>
        </CardHeader>
        <CardContent>
          <Facts
            rows={[
              ['Address', <Code key="url" long>{url}</Code>],
              ['State', endpointState(endpoint)],
              ['Events', types?.join(', ') ?? 'Every type'],
              ['Version', String(endpoint.envelope_version)],
            ]}
          />
        </CardContent>
      </Card>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Events</h2>
        <Loaded loading={events}>
          {({ data, next_cursor: next }) => (
            <>
              <Table
                caption="Events for this endpoint, the newest first"
                columns={['Time', 'Type', 'Payment', 'Mode', 'Delivery', 'Again']}
                empty="No events yet."
                mobileCards={data.map((event) => (
                  <EventCard key={event.id} event={event} endpointId={id} />
                ))}
              >
                {data.map((event) => (
                  <EventRow key={event.id} event={event} endpointId={id} />
                ))}
              </Table>
              <Pager to="webhook" id={id} next={next} />
            </>
          )}
        </Loaded>
      </section>
    </Page>
  );
}

interface EventRowProps {
  readonly event: PaymentEvent;
  readonly endpointId: string;
}

/** An endpoint gets the events of both modes, so each one says which it belongs to. */
function EventRow({ event, endpointId }: EventRowProps): ReactElement {
  const { registry } = useConfig();
  const { isOwner } = useAccount();
  const { type, payment, deliveries, created_at: time } = event;
  const isTest = payment !== null && networkOf(payment, registry)?.testnet === true;
  const delivery = deliveries.find(({ endpoint_id: id }) => id === endpointId);
  return (
    <TableRow>
      <TableCell className="text-muted-foreground">
        <Time at={time} />
      </TableCell>
      <TableCell>
        <Code>{type}</Code>
      </TableCell>
      <TableCell>
        {payment === null ? (
          <span className="text-muted-foreground">-</span>
        ) : (
          <AppLink to="payment" id={payment} testMode={isTest} standalone>
            <Code>{shortAddress(payment)}</Code>
          </AppLink>
        )}
      </TableCell>
      <TableCell>
        {payment === null ? null : (
          <Badge variant={isTest ? 'warning' : 'success'}>{isTest ? 'Test' : 'Live'}</Badge>
        )}
      </TableCell>
      <TableCell>{delivery === undefined ? null : wordsForDelivery(delivery)}</TableCell>
      <TableCell>{isOwner ? <ResendButton eventId={event.id} endpointId={endpointId} /> : null}</TableCell>
    </TableRow>
  );
}

function EventCard({ event, endpointId }: EventRowProps): ReactElement {
  const { registry } = useConfig();
  const { isOwner } = useAccount();
  const { type, payment, deliveries, created_at: time } = event;
  const isTest = payment !== null && networkOf(payment, registry)?.testnet === true;
  const delivery = deliveries.find(({ endpoint_id: id }) => id === endpointId);
  return (
    <Card size="sm" role="listitem">
      <CardContent className="gap-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Code>{type}</Code>
          {payment === null ? null : (
            <Badge variant={isTest ? 'warning' : 'success'}>{isTest ? 'Test' : 'Live'}</Badge>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
          <Time at={time} />
          {payment === null ? null : (
            <AppLink to="payment" id={payment} testMode={isTest} standalone>
              <Code>{shortAddress(payment)}</Code>
            </AppLink>
          )}
        </div>
        {delivery === undefined ? null : (
          <p className="border-t pt-2 text-muted-foreground">{wordsForDelivery(delivery)}</p>
        )}
        {isOwner ? (
          <div className="border-t pt-2">
            <ResendButton eventId={event.id} endpointId={endpointId} />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

function ResendButton({
  eventId,
  endpointId,
}: {
  readonly eventId: string;
  readonly endpointId: string;
}): ReactElement {
  const { client } = useAccount();
  const resend = useAction(async () => {
    await client.post('/v2/events/{id}/resend', {
      path: { id: eventId },
      body: { endpoint_id: endpointId },
    });
  });
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button variant="ghost" size="sm" busy={resend.busy} onClick={resend.run}>
        <RotateCwIcon />
        Send again
      </Button>
      <ErrorNotice message={resend.error} />
    </div>
  );
}
