import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { PlusIcon, ReceiptIcon, SearchIcon, XIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DownloadButton } from '../components/DownloadButton.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { messageOf } from '../error-message.ts';
import { useLoad } from '../hooks/use-load.ts';
import { exportRange, EXPORT_TIMEOUT_MS } from '../payments/export-range.ts';
import { loadPayments, type CheckedPayment } from '../payments/load-payments.ts';
import { AskedAmount, DestinationFlag, Network, StatusBadge } from '../payments/parts.tsx';
import {
  filtersForApi,
  readFilters,
  readSearch,
  type PaymentFilters,
} from '../payments/payment-filters.ts';
import { readPaymentId } from '../payments/payment-id.ts';
import { findNetwork, openNetworks } from '../payments/registry.ts';
import {
  forwardLabel,
  KIND_OPTIONS,
  kindLabel,
  PAYMENT_STATUS_OPTIONS,
} from '../payments/wording.ts';
import { hrefOf, openHref, useLocation } from '../router.ts';

function hasActiveFilters(filters: PaymentFilters): boolean {
  return Object.values(filters).some((value) => value !== '');
}

export default function PaymentsScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const filters = readFilters(query);
  const filtered = hasActiveFilters(filters);
  const page = useLoad(query.toString(), (signal) =>
    loadPayments(
      { client, destinations, registry },
      {
        ...filtersForApi(filters),
        livemode: !testMode,
        cursor: query.get('cursor') ?? undefined,
      },
      signal,
    ),
  );
  return (
    <Page
      title="Payments"
      intro="Track every customer payment, filter by status or network, or paste any payment id or ref to jump straight to it."
      action={
        <DownloadButton
          label="Download the last 366 days (CSV)"
          fileName={`zkpay-payments${testMode ? '-test' : ''}.csv`}
          load={() =>
            client.getFile('/v2/exports', {
              query: { ...exportRange(), livemode: !testMode, format: 'csv' },
              timeoutMs: EXPORT_TIMEOUT_MS,
            })
          }
        />
      }
    >
      <FilterForm key={query.toString()} filters={filters} />
      <Loaded loading={page}>
        {({ rows, next }) => (
          <>
            <Table
              caption="Payments, the newest first"
              columns={[
                'Created',
                'Ref',
                'Kind',
                { label: 'Amount', align: 'end' },
                'Network',
                'Status',
                'Forward',
                'Your reference',
                'Destination',
              ]}
              empty={filtered ? 'No payments match your filters.' : 'No payments here yet.'}
              emptyHint={
                filtered
                  ? 'Try clearing or adjusting your search filters.'
                  : 'Create a payment link and share it with a customer to receive your first payment.'
              }
              emptyIcon={<ReceiptIcon />}
              emptyAction={
                filtered ? (
                  <AppLink to="payments" buttonVariant="outline">
                    Clear filters
                  </AppLink>
                ) : (
                  <AppLink to="newLink" buttonVariant="outline">
                    <PlusIcon />
                    Create payment link
                  </AppLink>
                )
              }
              mobileCards={rows.map((row) => (
                <PaymentCard key={row.payment.id} {...row} />
              ))}
            >
              {rows.map((row) => (
                <PaymentRow key={row.payment.id} {...row} />
              ))}
            </Table>
            <Pager to="payments" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

function PaymentRow({ payment, check }: CheckedPayment): ReactElement {
  return (
    <TableRow className="transition-colors hover:bg-muted/50">
      <TableCell className="whitespace-nowrap text-muted-foreground">
        <Time at={payment.created_at} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <AppLink to="payment" id={payment.id} standalone>
          <Code>{payment.ref}</Code>
        </AppLink>
      </TableCell>
      <TableCell className="whitespace-nowrap">{kindLabel(payment.kind)}</TableCell>
      <TableCell className="text-end font-medium whitespace-nowrap">
        <AskedAmount payment={payment} />
      </TableCell>
      <TableCell>
        <Network id={payment.network} />
      </TableCell>
      <TableCell>
        <StatusBadge payment={payment} />
      </TableCell>
      <TableCell className="text-muted-foreground">{forwardLabel(payment.settlement_status)}</TableCell>
      <TableCell className="max-w-44 truncate">
        {payment.owner?.reference_id ?? <span className="text-muted-foreground">-</span>}
      </TableCell>
      <TableCell>
        <DestinationFlag check={check} />
      </TableCell>
    </TableRow>
  );
}

function PaymentCard({ payment, check }: CheckedPayment): ReactElement {
  return (
    <Card size="sm" role="listitem">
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
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-3 text-xs">
          <div>
            <span className="block text-muted-foreground">Network</span>
            <Network id={payment.network} />
          </div>
          <div>
            <span className="block text-muted-foreground">Forward</span>
            <span>{forwardLabel(payment.settlement_status)}</span>
          </div>
          <div>
            <span className="block text-muted-foreground">Created</span>
            <Time at={payment.created_at} />
          </div>
          <div>
            <span className="block text-muted-foreground">Kind</span>
            <span>{kindLabel(payment.kind)}</span>
          </div>
          {payment.owner?.reference_id ? (
            <div className="col-span-2">
              <span className="block text-muted-foreground">Your reference</span>
              <span className="break-all">{payment.owner.reference_id}</span>
            </div>
          ) : null}
        </div>
        {check.status === 'mine' ? null : (
          <div className="border-t pt-2">
            <DestinationFlag check={check} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function FilterForm({ filters }: { readonly filters: PaymentFilters }): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const [draft, setDraft] = useState(filters);
  const [mistake, setMistake] = useState<string>();
  const filtered = hasActiveFilters(filters);

  const search = async (): Promise<void> => {
    try {
      const found = readSearch(draft.q);
      if (found.kind === 'text') {
        openHref(hrefOf({ to: 'payments', query: { ...draft, q: found.q } }, testMode));
        return;
      }
      const { network } = await readPaymentId(found.id, registry);
      const isTest = findNetwork(registry, network)?.testnet ?? testMode;
      openHref(hrefOf({ to: 'payment', id: found.id }, isTest));
    } catch (error) {
      setMistake(messageOf(error));
    }
  };

  const fieldFor = (name: keyof PaymentFilters) => ({
    value: draft[name],
    onValueChange: (value: string) => {
      setDraft({ ...draft, [name]: value });
    },
  });
  const networks = openNetworks(registry, testMode).map(({ caip2, name }) => ({
    value: caip2,
    label: name,
  }));

  return (
    <Card size="sm">
      <CardContent>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void search();
          }}
        >
          <TextField
            label="Search"
            {...fieldFor('q')}
            placeholder="Payment ref, customer reference, zkpay1... id, address, or tx hash"
            hint="A payment ref finds a payment in zkpay. To recover funds you need the whole id."
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <SelectField
              label="Status"
              {...fieldFor('status')}
              options={[{ value: '', label: 'All' }, ...PAYMENT_STATUS_OPTIONS]}
            />
            <SelectField
              label="Network"
              {...fieldFor('network')}
              options={[{ value: '', label: 'All' }, ...networks]}
            />
            <SelectField
              label="Kind"
              {...fieldFor('kind')}
              options={[{ value: '', label: 'All' }, ...KIND_OPTIONS]}
            />
            <TextField label="Created from" kind="date" {...fieldFor('created_from')} />
            <TextField label="Created to" kind="date" {...fieldFor('created_to')} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit">
              <SearchIcon />
              Search
            </Button>
            {filtered ? (
              <AppLink to="payments" buttonVariant="ghost" buttonSize="sm">
                <XIcon />
                Clear filters
              </AppLink>
            ) : null}
          </div>
          <ErrorNotice message={mistake} />
        </form>
      </CardContent>
    </Card>
  );
}
