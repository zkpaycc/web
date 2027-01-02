import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { CopyButton } from '@zkpay/ui/components/copy-button';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { TextField } from '@zkpay/ui/components/text-field';
import { cn } from 'cn';
import { ChevronDownIcon, PlusIcon, ReceiptIcon, SearchIcon, XIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import type { Payment } from '../api/types.ts';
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
import { checkoutLink } from '../payments/links.ts';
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
import { ResolutionActions } from '../payments/ResolutionActions.tsx';
import {
  EXCEPTION_OPTIONS,
  kindLabel,
  PAYMENT_STATUS_OPTIONS,
  wordsForException,
} from '../payments/wording.ts';
import { hrefOf, openHref, useLocation } from '../router.ts';

function hasActiveFilters(filters: PaymentFilters): boolean {
  return Object.values(filters).some((value) => value !== '');
}

type QuickTab = 'all' | 'attention' | 'single' | 'per_customer';

function activeTabOf(filters: PaymentFilters): QuickTab {
  if (filters.exception !== '') return 'attention';
  if (filters.kind === 'single') return 'single';
  if (filters.kind === 'per_customer') return 'per_customer';
  return 'all';
}

export default function PaymentsScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const filters = readFilters(query);
  const filtered = hasActiveFilters(filters);
  const currentTab = activeTabOf(filters);
  const isAttentionView = currentTab === 'attention';
  const [savedRows, setSavedRows] = useState<ReadonlyMap<string, Payment>>(new Map());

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

  const tabs: readonly { readonly id: QuickTab; readonly label: string; readonly query: Record<string, string | undefined> }[] = [
    { id: 'all', label: 'All', query: {} },
    { id: 'attention', label: 'Needs attention', query: { exception: 'any' } },
    { id: 'single', label: 'One-time', query: { kind: 'single' } },
    { id: 'per_customer', label: 'Channels', query: { kind: 'per_customer' } },
  ];

  const onSavedPayment = (updated: Payment): void => {
    setSavedRows((prev) => new Map(prev).set(updated.id, updated));
  };

  return (
    <Page
      title="Payments"
      intro="Every payment and every payment channel of your account."
      action={
        <div className="flex flex-wrap items-center gap-2">
          <DownloadButton
            label="Export 12 months"
            fileName={`zkpay-payments${testMode ? '-test' : ''}.csv`}
            load={() =>
              client.getFile('/v2/exports', {
                query: (() => {
                  const range = exportRange();
                  return {
                    created_from: range.from,
                    created_to: range.to,
                    livemode: !testMode,
                    format: 'csv' as const,
                  };
                })(),
                timeoutMs: EXPORT_TIMEOUT_MS,
              })
            }
          />
          <AppLink to="newPayment" buttonVariant="default">
            <PlusIcon />
            New payment
          </AppLink>
        </div>
      }
    >
      <nav aria-label="Payment views" className="flex flex-wrap gap-1 border-b">
        {tabs.map((tab) => {
          const isSelected = currentTab === tab.id;
          return (
            <AppLink
              key={tab.id}
              to="payments"
              query={tab.query}
              current={isSelected}
              className={cn(
                'inline-flex min-h-11 min-w-11 items-center justify-center border-b-2 px-2.5 text-sm font-medium no-underline transition-[color,border-color] duration-150 ease-out sm:px-3',
                isSelected
                  ? 'border-primary text-foreground'
                  : 'border-transparent text-muted-foreground hover:border-border hover:text-foreground',
              )}
            >
              {tab.label}
            </AppLink>
          );
        })}
      </nav>

      <FilterForm key={query.toString()} filters={filters} showExceptionFilter={isAttentionView} />

      <Loaded loading={page}>
        {({ rows, next }) => {
          const displayRows = rows.map((row) => {
            const override = savedRows.get(row.payment.id);
            return override === undefined ? row : { ...row, payment: override };
          });
          return (
            <>
              <Table
                caption="Payments, the newest first"
                columns={[
                  'Payment',
                  'Type',
                  { label: 'Amount', align: 'end' },
                  'Network',
                  'Status',
                  'Action',
                ]}
                empty={
                  isAttentionView
                    ? 'Nothing needs your attention.'
                    : filtered
                      ? 'No payments match your filters.'
                      : 'No payments here yet.'
                }
                emptyHint={
                  isAttentionView
                    ? 'Payments with the wrong amount, coin or network show up here, and those that came late or were not forwarded.'
                    : filtered
                      ? 'Change the filters, or clear them.'
                      : 'Create a payment and share its checkout link with a customer.'
                }
                emptyIcon={<ReceiptIcon />}
                emptyAction={
                  filtered ? (
                    <AppLink to="payments" buttonVariant="outline">
                      Clear filters
                    </AppLink>
                  ) : (
                    <AppLink to="newPayment" buttonVariant="outline">
                      <PlusIcon />
                      New payment
                    </AppLink>
                  )
                }
                mobileCards={displayRows.map((row) => (
                  <PaymentCard
                    key={row.payment.id}
                    {...row}
                    showResolution={isAttentionView}
                    onSaved={onSavedPayment}
                  />
                ))}
              >
                {displayRows.map((row) => (
                  <PaymentRow
                    key={row.payment.id}
                    {...row}
                    showResolution={isAttentionView}
                    onSaved={onSavedPayment}
                  />
                ))}
              </Table>
              <Pager to="payments" next={next} />
            </>
          );
        }}
      </Loaded>
    </Page>
  );
}

interface RowProps extends CheckedPayment {
  readonly showResolution: boolean;
  readonly onSaved: (payment: Payment) => void;
}

function ExceptionTags({ payment }: { readonly payment: Payment }): ReactElement | null {
  const tags = [...(payment.amount_status === 'partial' ? ['partial'] : []), ...payment.exceptions];
  if (tags.length === 0) return null;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {tags.map((name) => (
        <Badge key={name} variant="warning">
          {wordsForException(name).label}
        </Badge>
      ))}
    </div>
  );
}

function PaymentRow({ payment, check, showResolution, onSaved }: RowProps): ReactElement {
  const { payHost } = useConfig();
  return (
    <TableRow className="transition-colors hover:bg-muted/50">
      <TableCell className="min-w-44">
        <AppLink to="payment" id={payment.id} standalone className="font-medium">
          {payment.owner?.reference_id ?? <Code>{payment.ref}</Code>}
        </AppLink>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {payment.owner?.reference_id ? <Code>{payment.ref}</Code> : null}
          <Time at={payment.created_at} />
        </div>
        {showResolution ? <ExceptionTags payment={payment} /> : null}
      </TableCell>
      <TableCell className="whitespace-nowrap">{kindLabel(payment.kind)}</TableCell>
      <TableCell className="text-end font-medium whitespace-nowrap">
        <AskedAmount payment={payment} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <Network id={payment.network} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        <StatusBadge payment={payment} />
      </TableCell>
      <TableCell className="whitespace-nowrap">
        {check.status !== 'mine' ? (
          <DestinationFlag check={check} />
        ) : showResolution ? (
          <div className="shrink-0 whitespace-nowrap">
            <ResolutionActions payment={payment} onSaved={onSaved} />
          </div>
        ) : (
          <CopyButton
            value={checkoutLink(payHost, payment.id)}
            label="Copy link"
            variant="outline"
            size="sm"
            className="shrink-0 whitespace-nowrap"
          />
        )}
      </TableCell>
    </TableRow>
  );
}

function PaymentCard({ payment, check, showResolution, onSaved }: RowProps): ReactElement {
  const { payHost } = useConfig();
  return (
    <Card size="sm" role="listitem">
      <CardContent className="gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-col gap-0.5">
            <AppLink to="payment" id={payment.id} standalone className="font-medium">
              {payment.owner?.reference_id ?? <Code>{payment.ref}</Code>}
            </AppLink>
            <span className="text-base font-semibold">
              <AskedAmount payment={payment} />
            </span>
          </div>
          <StatusBadge payment={payment} />
        </div>
        {showResolution ? <ExceptionTags payment={payment} /> : null}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 border-t pt-3 text-xs">
          <div>
            <span className="block text-muted-foreground">Network</span>
            <Network id={payment.network} />
          </div>
          <div>
            <span className="block text-muted-foreground">Type</span>
            <span>{kindLabel(payment.kind)}</span>
          </div>
          <div>
            <span className="block text-muted-foreground">Created</span>
            <Time at={payment.created_at} />
          </div>
          <div>
            <span className="block text-muted-foreground">Ref</span>
            <Code>{payment.ref}</Code>
          </div>
        </div>
        <div className="border-t pt-2">
          {check.status !== 'mine' ? (
            <DestinationFlag check={check} />
          ) : showResolution ? (
            <ResolutionActions payment={payment} onSaved={onSaved} />
          ) : (
            <CopyButton
              value={checkoutLink(payHost, payment.id)}
              label="Copy link"
              variant="outline"
              size="sm"
            />
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function FilterForm({
  filters,
  showExceptionFilter,
}: {
  readonly filters: PaymentFilters;
  readonly showExceptionFilter: boolean;
}): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const [draft, setDraft] = useState(filters);
  const [showDates, setShowDates] = useState(
    filters.created_from !== '' || filters.created_to !== '',
  );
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
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void search();
          }}
        >
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
            <div className="min-w-0 flex-1">
              <TextField
                label="Search"
                {...fieldFor('q')}
                placeholder="Reference, id, address or transaction"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:flex lg:items-end">
              {showExceptionFilter ? (
                <SelectField
                  label="Reason"
                  value={draft.exception || 'any'}
                  onValueChange={(value) => {
                    setDraft({ ...draft, exception: value });
                  }}
                  options={[{ value: 'any', label: 'Any reason' }, ...EXCEPTION_OPTIONS]}
                />
              ) : (
                <SelectField
                  label="Status"
                  {...fieldFor('status')}
                  options={[{ value: '', label: 'All' }, ...PAYMENT_STATUS_OPTIONS]}
                />
              )}
              <SelectField
                label="Network"
                {...fieldFor('network')}
                options={[{ value: '', label: 'All' }, ...networks]}
              />
              <Button type="submit" variant="secondary">
                <SearchIcon />
                Search
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showDates}
              onClick={() => {
                setShowDates((open) => !open);
              }}
            >
              Date range
              <ChevronDownIcon className={cn('size-4 transition-transform', showDates && 'rotate-180')} />
            </Button>
            {filtered ? (
              <AppLink to="payments" buttonVariant="ghost" buttonSize="sm">
                <XIcon />
                Clear filters
              </AppLink>
            ) : null}
          </div>

          {showDates ? (
            <div className="grid grid-cols-1 gap-3 border-t pt-3 sm:grid-cols-2 lg:max-w-md">
              <TextField label="Created from" kind="date" {...fieldFor('created_from')} />
              <TextField label="Created to" kind="date" {...fieldFor('created_to')} />
            </div>
          ) : null}

          <ErrorNotice message={mistake} />
        </form>
      </CardContent>
    </Card>
  );
}
