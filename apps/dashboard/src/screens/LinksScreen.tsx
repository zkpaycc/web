import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { LinkIcon, PlusIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Code } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useLoad } from '../hooks/use-load.ts';
import { checkoutLink } from '../payments/links.ts';
import { loadPayments } from '../payments/load-payments.ts';
import { AskedAmount, DestinationFlag, Network, StatusBadge } from '../payments/parts.tsx';
import { kindLabel } from '../payments/wording.ts';
import { useLocation } from '../router.ts';

export default function LinksScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { payHost, registry } = useConfig();
  const { query, testMode } = useLocation();
  const cursor = query.get('cursor') ?? undefined;
  const page = useLoad(cursor ?? '', (signal) =>
    loadPayments({ client, destinations, registry }, { livemode: !testMode, cursor }, signal),
  );
  return (
    <Page
      title="Payment links"
      intro="Shareable links and permanent payment addresses for one-time orders, tips, or returning customers."
      action={
        <AppLink to="newLink" buttonVariant="default">
          <PlusIcon />
          New link
        </AppLink>
      }
    >
      <Loaded loading={page}>
        {({ rows, next }) => (
          <>
            <Table
              caption="Payment links, the newest first"
              columns={[
                'Ref',
                'Kind',
                { label: 'Amount', align: 'end' },
                'Network',
                'Status',
                'Checkout link',
              ]}
              empty="No payment links yet."
              emptyHint="Create a link in seconds and send it to your customer or display its QR code."
              emptyIcon={<LinkIcon />}
              emptyAction={
                <AppLink to="newLink" buttonVariant="outline">
                  <PlusIcon />
                  New link
                </AppLink>
              }
              mobileCards={rows.map(({ payment, check }) => (
                <Card key={payment.id} size="sm" role="listitem">
                  <CardContent className="gap-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-col gap-0.5">
                        <span className="text-base font-semibold">
                          <AskedAmount payment={payment} />
                        </span>
                        <AppLink to="payment" id={payment.id} standalone className="inline-flex min-h-11 items-center text-xs">
                          <Code>{payment.ref}</Code>
                        </AppLink>
                      </div>
                      <StatusBadge payment={payment} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-xs">
                      <Network id={payment.network} />
                      <span className="text-muted-foreground">{kindLabel(payment.kind)}</span>
                    </div>
                    <div className="border-t pt-2.5">
                      {check.status === 'mine' ? (
                        <CopyButton
                          value={checkoutLink(payHost, payment.id)}
                          label="Copy checkout link"
                          size="sm"
                        />
                      ) : (
                        <DestinationFlag check={check} />
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            >
              {rows.map(({ payment, check }) => (
                <TableRow key={payment.id}>
                  <TableCell>
                    <AppLink to="payment" id={payment.id} standalone>
                      <Code>{payment.ref}</Code>
                    </AppLink>
                  </TableCell>
                  <TableCell>{kindLabel(payment.kind)}</TableCell>
                  <TableCell className="text-end font-medium">
                    <AskedAmount payment={payment} />
                  </TableCell>
                  <TableCell>
                    <Network id={payment.network} />
                  </TableCell>
                  <TableCell>
                    <StatusBadge payment={payment} />
                  </TableCell>
                  <TableCell>
                    {check.status === 'mine' ? (
                      <CopyButton
                        value={checkoutLink(payHost, payment.id)}
                        label="Copy checkout link"
                        size="sm"
                      />
                    ) : (
                      <DestinationFlag check={check} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </Table>
            <Pager to="links" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
