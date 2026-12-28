import { Alert, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { ExternalLink, TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { statusLook } from '@zkpay/ui/lib/payment-status';
import { cn } from 'cn';
import { ArrowLeftIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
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
import { useLoad } from '../hooks/use-load.ts';
import { ShareSheet } from '../links/ShareSheet.tsx';
import { forwardLink, recordLink } from '../payments/links.ts';
import { checked, type CheckedPayment } from '../payments/load-payments.ts';
import {
  AskedAmount,
  DestinationFlag,
  ForwardedBy,
  Network,
  StatusBadge,
} from '../payments/parts.tsx';
import { ResolutionActions } from '../payments/ResolutionActions.tsx';
import { forwardLabel, kindLabel, wordsForPayment } from '../payments/wording.ts';
import { RefundPanel } from '../refunds/RefundPanel.tsx';
import { useLocation } from '../router.ts';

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
  return <Loaded loading={loading}>{(row) => <PaymentDetail {...row} />}</Loaded>;
}

function PaymentDetail({ payment: loadedPayment, check }: CheckedPayment): ReactElement {
  const [saved, setSaved] = useState<Payment>();
  const payment = saved ?? loadedPayment;
  const { label, meaning } = wordsForPayment(payment);
  const { variant, Icon } = statusLook(payment.status);

  return (
    <Page
      title={`Payment ${payment.ref}`}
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

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
              <CardDescription>
                <span className="text-lg font-semibold text-foreground">
                  <AskedAmount payment={payment} />
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="gap-5">
              <Facts
                rows={[
                  ['Asked for', <AskedAmount key="asked" payment={payment} />],
                  ['Arrived', <Arrived key="arrived" payment={payment} />],
                  ['Forward', forwardLabel(payment.settlement_status)],
                  ['Kind', kindLabel(payment.kind)],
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

          <Transfers payment={payment} />
          <RefundPanel payment={payment} onSaved={setSaved} />
        </div>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Share it</CardTitle>
            <CardDescription>
              Send the checkout link or show the QR code to your customer.
            </CardDescription>
          </CardHeader>
          <CardContent className="gap-5">
            {check.status === 'mine' ? (
              <>
                <ShareSheet terms={check.terms} />
                <ExplorerLinks id={check.terms.id} />
              </>
            ) : (
              <ErrorNotice message={`Don't share or pay this payment. ${check.reason}`} />
            )}
          </CardContent>
        </Card>
      </div>
    </Page>
  );
}

function Arrived({ payment }: { readonly payment: Payment }): ReactElement {
  const { asset, received } = payment;
  return (
    <>
      <Amount asset={asset} amount={received.confirmed} />
      {received.pending === '0' ? null : (
        <>
          , and <Amount asset={asset} amount={received.pending} /> that is not final yet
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

function Transfers({ payment }: { readonly payment: Payment }): ReactElement {
  const { transfers, settlements } = payment;
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">What arrived</h2>
        <Table
          caption="Transfers to the payment address"
          columns={['Time', { label: 'Amount', align: 'end' }, 'Network', 'From', 'State', 'Transaction']}
          empty="Nothing has arrived yet."
          mobileCards={transfers.map((transfer, index) => (
            <Card key={`${transfer.tx_hash} ${String(index)}`} size="sm" role="listitem">
              <CardContent className="gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    <Amount asset={transfer.asset} amount={transfer.amount} />
                  </span>
                  <span className="text-muted-foreground">
                    {transfer.status === 'confirmed' ? 'Final' : 'Not final yet'}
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
                <Amount asset={transfer.asset} amount={transfer.amount} />
              </TableCell>
              <TableCell className="whitespace-nowrap">
                <Network id={transfer.network} />
              </TableCell>
              <TableCell className="min-w-44">
                {transfer.from === null ? (
                  <span className="text-muted-foreground">Unknown</span>
                ) : (
                  <Code long>{addressOf(transfer.from)}</Code>
                )}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {transfer.status === 'confirmed' ? 'Final' : 'Not final yet'}
              </TableCell>
              <TableCell className="min-w-48">
                <TransactionLink network={transfer.network} hash={transfer.tx_hash} />
              </TableCell>
            </TableRow>
          ))}
        </Table>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">What was sent to you</h2>
        <Table
          caption="Forwards to your address"
          columns={[
            'Time',
            { label: 'You got', align: 'end' },
            { label: 'Fee', align: 'end' },
            'Forwarded by',
            'State',
            'Transaction',
          ]}
          empty="Nothing was forwarded yet."
          mobileCards={settlements.map((forward, index) => (
            <Card key={`${forward.tx_hash} ${String(index)}`} size="sm" role="listitem">
              <CardContent className="gap-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    <Amount asset={forward.asset} amount={forward.merchant_amount} />
                  </span>
                  <span className="text-muted-foreground">
                    {forward.kind === 'deferred' ? 'Could not be forwarded' : 'Sent'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                  <span>
                    Fee: <Amount asset={forward.asset} amount={forward.fee_amount} />
                  </span>
                  <Time at={forward.block_time} />
                </div>
                <div className="flex flex-col gap-1 border-t pt-2">
                  <span>
                    Forwarded by: <ForwardedBy network={forward.network} wallet={forward.swept_by} />
                  </span>
                  <span>
                    Tx: <TransactionLink network={forward.network} hash={forward.tx_hash} />
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        >
          {settlements.map((forward, index) => (
            <TableRow key={`${forward.tx_hash} ${String(index)}`}>
              <TableCell className="text-muted-foreground">
                <Time at={forward.block_time} />
              </TableCell>
              <TableCell className="text-end font-medium">
                <Amount asset={forward.asset} amount={forward.merchant_amount} />
              </TableCell>
              <TableCell className="text-end text-muted-foreground">
                <Amount asset={forward.asset} amount={forward.fee_amount} />
              </TableCell>
              <TableCell>
                <ForwardedBy network={forward.network} wallet={forward.swept_by} />
              </TableCell>
              <TableCell>{forward.kind === 'deferred' ? 'Could not be forwarded' : 'Sent'}</TableCell>
              <TableCell>
                <TransactionLink network={forward.network} hash={forward.tx_hash} />
              </TableCell>
            </TableRow>
          ))}
        </Table>
      </section>
    </div>
  );
}
