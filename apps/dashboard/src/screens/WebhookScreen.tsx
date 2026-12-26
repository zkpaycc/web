import { Button } from '@zkpay/ui';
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
    <>
      <Page title="Webhook endpoint" intro={<AppLink to="webhooks">Back to Webhooks</AppLink>}>
        <EndpointHealth endpoint={endpoint} />
        <Facts
          rows={[
            ['Address', <Code key="url">{url}</Code>],
            ['State', endpointState(endpoint)],
            ['Events', types?.join(', ') ?? 'Every type'],
            ['Version', String(endpoint.envelope_version)],
          ]}
        />
        {isOwner ? <PingButton endpoint={endpoint} /> : null}
      </Page>
      <section className="zk-card zk-stack">
        <h2>Events</h2>
        <Loaded loading={events}>
          {({ data, next_cursor: next }) => (
            <>
              <Table
                caption="Events for this endpoint, the newest first"
                columns={['Time', 'Type', 'Payment', 'Mode', 'Delivery', 'Again']}
                empty="No events yet."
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
    </>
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
    <tr>
      <td>
        <Time at={time} />
      </td>
      <td>{type}</td>
      <td>
        {payment === null ? null : (
          <AppLink to="payment" id={payment} testMode={isTest}>
            <Code>{shortAddress(payment)}</Code>
          </AppLink>
        )}
      </td>
      <td>
        {payment === null ? null : (
          <span className={`zk-badge zk-badge--${isTest ? 'testnet' : 'success'}`}>
            {isTest ? 'Test' : 'Live'}
          </span>
        )}
      </td>
      <td>{delivery === undefined ? null : wordsForDelivery(delivery)}</td>
      <td>{isOwner ? <ResendButton eventId={event.id} endpointId={endpointId} /> : null}</td>
    </tr>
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
    <>
      <Button variant="quiet" busy={resend.busy} onClick={resend.run}>
        Send again
      </Button>
      <ErrorNotice message={resend.error} />
    </>
  );
}
