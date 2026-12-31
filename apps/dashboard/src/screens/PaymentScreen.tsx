import { Alert, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { Disclosure } from '@zkpay/ui/components/disclosure';
import { ExternalLink, TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { cn } from 'cn';
import { ArrowLeftIcon, CheckIcon, RefreshCwIcon } from 'lucide-react';
import { useEffect, useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf, shortAddress } from '../accounts.ts';
import type { Payment } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Facts } from '../components/Facts.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Amount, Code, Time, TransactionLink } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useAction } from '../hooks/use-action.ts';
import { useLoad } from '../hooks/use-load.ts';
import { ShareSheet } from '../links/ShareSheet.tsx';
import { forwardLink, recordLink } from '../payments/links.ts';
import { checked, type CheckedPayment } from '../payments/load-payments.ts';
import { AskedAmount, DestinationFlag, Network, StatusBadge } from '../payments/parts.tsx';
import { ResolutionActions } from '../payments/ResolutionActions.tsx';
import { forwardLabel, kindLabel, wordsForPayment } from '../payments/wording.ts';
import { useLocation } from '../router.ts';

const AUTO_REFRESH_MS = 5_000;

export default function PaymentScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const { id } = useLocation();
  const loading = useLoad(id, async (signal) =>
    checked(await client.get('/v2/payments/{id}', { path: { id }, signal }), {
      destinations,
      registry,
    }),
  );
  return (
    <Loaded loading={loading}>
      {(row) => <PaymentDetail {...row} onRefresh={() => void loading.reload()} />}
    </Loaded>
  );
}

function newestFirst<T extends { readonly block_time: string }>(rows: readonly T[]): T[] {
  return rows
    .map((row, index) => ({ row, index, time: Date.parse(row.block_time) }))
    .sort((a, b) =>
      Number.isFinite(a.time) && Number.isFinite(b.time) && a.time !== b.time
        ? b.time - a.time
        : b.index - a.index,
    )
    .map(({ row }) => row);
}

function isSettledOneTime(payment: Payment): boolean {
  return (
    payment.kind === 'single' &&
    ['paid', 'paid_within_tolerance', 'paid_late', 'overpaid'].includes(payment.status) &&
    payment.settlement_status === 'forwarded'
  );
}

function LifecycleStepper({ payment }: { readonly payment: Payment }): ReactElement {
  const hasTransfer = payment.transfers.length > 0;
  const isConfirmed = ['paid', 'paid_within_tolerance', 'paid_late', 'overpaid'].includes(payment.status);
  const isSent = payment.settlement_status === 'forwarded';
  const steps = [
    { label: 'Created', done: true },
    { label: 'Seen', done: hasTransfer || isConfirmed || isSent },
    { label: 'Confirmed', done: isConfirmed || isSent },
    { label: 'Sent to your address', done: isSent },
  ] as const;

  return (
    <ol aria-label="Payment progress" className="grid grid-cols-2 gap-3 border-b pb-5 sm:grid-cols-4">
      {steps.map(({ label, done }) => (
        <li key={label} className="flex min-w-0 flex-col gap-2">
          <span className={cn('h-1.5 rounded-full', done ? 'bg-success' : 'bg-border')} />
          <span
            className={cn(
              'flex items-center gap-1.5 text-xs font-medium',
              done ? 'text-foreground' : 'text-muted-foreground',
            )}
          >
            {done ? <CheckIcon aria-hidden="true" className="size-3.5 shrink-0 text-success" /> : null}
            <span>{label}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function PaymentDetail({
  payment: loadedPayment,
  check,
  onRefresh,
}: CheckedPayment & { readonly onRefresh: () => void }): ReactElement {
  const [saved, setSaved] = useState<Payment>();
  const payment = saved ?? loadedPayment;
  const { label, meaning } = wordsForPayment(payment);
  const { variant, Icon } = statusLook(payment.status);
  const isChannel = payment.kind === 'per_customer';
  const isPaidOneTime =
    !isChannel &&
    ['paid', 'paid_within_tolerance', 'paid_late', 'overpaid'].includes(payment.status);
  const shouldPoll = !isSettledOneTime(payment);

  useEffect(() => {
    if (!shouldPoll) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') onRefresh();
    }, AUTO_REFRESH_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [shouldPoll, onRefresh]);

  const confirmedTransfers = payment.transfers.filter((t) => t.status === 'confirmed');
  const latestTransfer = newestFirst(payment.transfers)[0];

  const shareContent =
    check.status === 'mine' ? (
      <>
        <ShareSheet terms={check.terms} isChannel={isChannel} />
        <ExplorerLinks id={check.terms.id} />
      </>
    ) : (
      <ErrorNotice message={`Don't share or pay this payment. ${check.reason}`} />
    );

  return (
    <Page
      title={isChannel ? `Channel ${payment.ref}` : `Payment ${payment.ref}`}
      breadcrumb={
        <AppLink
          to="payments"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="size-4" />
          <span>Back to Payments</span>
        </AppLink>
      }
      action={<StatusBadge payment={payment} />}
    >
      <Alert variant={variant}>
        <Icon />
        <AlertTitle>{label}</AlertTitle>
        <AlertDescription>{meaning}</AlertDescription>
      </Alert>

      {isChannel ? (
        <section aria-label="Channel totals" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card size="sm">
            <CardContent className="gap-1">
              <span className="text-xs font-medium text-muted-foreground">Total confirmed</span>
              <span className="text-2xl font-semibold tabular-nums">
                <Amount asset={payment.asset} amount={payment.received.confirmed} />
              </span>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="gap-1">
              <span className="text-xs font-medium text-muted-foreground">Confirmed deposits</span>
              <span className="text-2xl font-semibold tabular-nums">
                {String(confirmedTransfers.length)}
              </span>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="gap-1">
              <span className="text-xs font-medium text-muted-foreground">Last deposit</span>
              <span className="text-sm font-medium">
                {latestTransfer === undefined ? 'None yet' : <Time at={latestTransfer.block_time} />}
              </span>
            </CardContent>
          </Card>
        </section>
      ) : null}

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
            <CardDescription>
              <span className="text-lg font-semibold text-foreground">
                <AskedAmount payment={payment} />
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent className="gap-5">
            {isChannel ? null : <LifecycleStepper payment={payment} />}
            <Facts
              rows={[
                ['Asked for', <AskedAmount key="asked" payment={payment} />],
                ['Arrived', <Arrived key="arrived" payment={payment} />],
                ['Forward', forwardLabel(payment.settlement_status)],
                ['Type', kindLabel(payment.kind)],
                ['Network', <Network key="network" id={payment.network} />],
                ['Created', <Time key="created" at={payment.created_at} />],
                ['Payment ref', <Code key="ref">{payment.ref}</Code>],
                ['Your reference', payment.owner?.reference_id ?? 'None'],
                ['Destination', <DestinationFlag key="destination" check={check} />],
              ]}
            />
            <ResolutionActions payment={payment} onSaved={setSaved} />
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>{isChannel ? 'Share channel' : 'Share it'}</CardTitle>
            <CardDescription>
              {isChannel
                ? 'Give your customer this address or its QR code, or put it on your own page.'
                : 'Send the checkout link or show the QR code to your customer.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="gap-5">
            {isPaidOneTime ? (
              <Disclosure title="Show link and QR code">
                <div className="flex flex-col gap-4 pt-3">{shareContent}</div>
              </Disclosure>
            ) : (
              shareContent
            )}
          </CardContent>
        </Card>
      </div>

      <Transfers payment={payment} />
      <WebhookDeliveries paymentId={payment.id} />
    </Page>
  );
}

function deliverySummary(
  deliveries: readonly { readonly status: string }[],
): { readonly label: string; readonly variant: 'success' | 'warning' | 'outline' } {
  if (deliveries.some((d) => d.status === 'delivered')) {
    return { label: 'delivered', variant: 'success' };
  }
  const failing = deliveries.find((d) => d.status === 'failed' || d.status === 'dead');
  if (failing !== undefined) {
    return { label: failing.status, variant: 'warning' };
  }
  return { label: deliveries[0]?.status ?? 'pending', variant: 'outline' };
}

function WebhookDeliveries({ paymentId }: { readonly paymentId: string }): ReactElement {
  const { client } = useAccount();
  const events = useLoad(`events-${paymentId}`, (signal) =>
    client.get('/v2/events', { query: { payment: paymentId, limit: 20 }, signal }),
  );
  const resend = useAction(async (eventId: string) => {
    await client.post('/v2/events/{id}/resend', { path: { id: eventId }, body: {} });
    await events.reload();
  });

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-base font-semibold">Webhook deliveries</h2>
      <Loaded loading={events}>
        {({ data }) => (
          <Table
            caption="Webhook events for this payment"
            columns={['Event', 'Status', 'Created', 'Action']}
            empty="No webhook events yet."
            mobileCards={data.map((event) => {
              const summary = deliverySummary(event.deliveries);
              return (
                <Card key={event.id} size="sm" role="listitem">
                  <CardContent className="gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <Code>{event.type}</Code>
                      <Badge variant={summary.variant}>{summary.label}</Badge>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <Time at={event.created_at} />
                      <Button
                        variant="outline"
                        size="sm"
                        busy={resend.busy}
                        onClick={() => { resend.run(event.id); }}
                      >
                        <RefreshCwIcon />
                        Resend
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          >
            {data.map((event) => {
              const summary = deliverySummary(event.deliveries);
              return (
                <TableRow key={event.id}>
                  <TableCell className="whitespace-nowrap">
                    <Code>{event.type}</Code>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge variant={summary.variant}>{summary.label}</Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    <Time at={event.created_at} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Button
                      variant="outline"
                      size="sm"
                      className="shrink-0 whitespace-nowrap"
                      busy={resend.busy}
                      onClick={() => { resend.run(event.id); }}
                    >
                      <RefreshCwIcon />
                      Resend
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </Table>
        )}
      </Loaded>
      <ErrorNotice message={resend.error} />
    </section>
  );
}

function Arrived({ payment }: { readonly payment: Payment }): ReactElement {
  const { asset, received } = payment;
  return (
    <>
      <Amount asset={asset} amount={received.confirmed} />
      {received.pending === '0' ? null : (
        <>
          , and <Amount asset={asset} amount={received.pending} /> that is not confirmed yet
        </>
      )}
    </>
  );
}

function ExplorerLinks({ id }: { readonly id: string }): ReactElement {
  const { payHost } = useConfig();
  const linkClass = cn(TEXT_LINK_CLASSES, 'inline-flex min-h-11 items-center');
  return (
    <div className="flex flex-col items-start border-t pt-2 text-sm">
      <ExternalLink href={recordLink(payHost, id)} className={linkClass}>
        Open in explorer
      </ExternalLink>
      <ExternalLink href={forwardLink(payHost, id)} className={linkClass}>
        Forward or recover without zkpay
      </ExternalLink>
    </div>
  );
}

function matchBadge(match: string): ReactElement | null {
  if (match === 'wrong_asset') return <Badge variant="warning">Different token</Badge>;
  if (match === 'wrong_network') return <Badge variant="warning">Wrong network</Badge>;
  if (match === 'unknown_asset') return <Badge variant="warning">Unknown token</Badge>;
  return null;
}

function Transfers({ payment }: { readonly payment: Payment }): ReactElement {
  const transfers = newestFirst(payment.transfers);
  const settlements = newestFirst(payment.settlements);
  const destinationAddress = addressOf(payment.destination);

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Incoming transfers</h2>
        <Table
          caption="Transfers to the payment address"
          columns={['Time', { label: 'Amount', align: 'end' }, 'Network', 'From', 'State', 'Transaction']}
          empty="Nothing has arrived yet."
          mobileCards={transfers.map((transfer, index) => (
            <Card key={`${transfer.tx_hash} ${String(index)}`} size="sm" role="listitem">
              <CardContent className="gap-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                    <Amount asset={transfer.asset} amount={transfer.amount} />
                    {matchBadge(transfer.match)}
                  </span>
                  <span className="text-muted-foreground">
                    {transfer.status === 'confirmed' ? 'Confirmed' : 'Not confirmed yet'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Network id={transfer.network} />
                  <Time at={transfer.block_time} />
                </div>
                <div className="flex flex-col gap-1 border-t pt-2">
                  <span className="text-muted-foreground">
                    From:{' '}
                    {transfer.from === null ? 'Unknown' : <Code>{shortAddress(addressOf(transfer.from))}</Code>}
                  </span>
                  <span>
                    Tx: <TransactionLink network={transfer.network} hash={transfer.tx_hash} />
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        >
          {transfers.map((transfer, index) => (
            <TableRow key={`${transfer.tx_hash} ${String(index)}`}>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                <Time at={transfer.block_time} />
              </TableCell>
              <TableCell className="text-end font-medium whitespace-nowrap">
                <span className="inline-flex items-center justify-end gap-2">
                  {matchBadge(transfer.match)}
                  <Amount asset={transfer.asset} amount={transfer.amount} />
                </span>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Network id={transfer.network} />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {transfer.from === null ? (
                  <span className="text-muted-foreground">Unknown</span>
                ) : (
                  <span title={addressOf(transfer.from)}>
                    <Code>{shortAddress(addressOf(transfer.from))}</Code>
                  </span>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {transfer.status === 'confirmed' ? 'Confirmed' : 'Not confirmed yet'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <TransactionLink network={transfer.network} hash={transfer.tx_hash} />
              </TableCell>
            </TableRow>
          ))}
        </Table>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Sent to your address</h2>
        <Table
          caption="Transfers to your address"
          columns={['Time', { label: 'Amount', align: 'end' }, 'Your address', 'State', 'Transaction']}
          empty="Nothing has been sent to your address yet."
          mobileCards={settlements.map((forward, index) => (
            <Card key={`${forward.tx_hash} ${String(index)}`} size="sm" role="listitem">
              <CardContent className="gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    <Amount asset={forward.asset} amount={forward.merchant_amount} />
                  </span>
                  <span className="text-muted-foreground">
                    {forward.kind === 'deferred' ? 'Could not deliver' : 'Sent'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                  <Code>{shortAddress(destinationAddress)}</Code>
                  <Time at={forward.block_time} />
                </div>
                <div className="border-t pt-2">
                  Tx: <TransactionLink network={forward.network} hash={forward.tx_hash} />
                </div>
              </CardContent>
            </Card>
          ))}
        >
          {settlements.map((forward, index) => (
            <TableRow key={`${forward.tx_hash} ${String(index)}`}>
              <TableCell className="whitespace-nowrap text-muted-foreground">
                <Time at={forward.block_time} />
              </TableCell>
              <TableCell className="text-end font-medium whitespace-nowrap">
                <Amount asset={forward.asset} amount={forward.merchant_amount} />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Code>{shortAddress(destinationAddress)}</Code>
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {forward.kind === 'deferred' ? 'Could not deliver' : 'Sent'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <TransactionLink network={forward.network} hash={forward.tx_hash} />
              </TableCell>
            </TableRow>
          ))}
        </Table>
      </section>
    </div>
  );
}
