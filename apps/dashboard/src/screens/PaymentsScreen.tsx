import { Button, DateField, PaymentRefText, SelectField, TextField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DownloadButton } from '../components/DownloadButton.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Time } from '../components/values.tsx';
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

export default function PaymentsScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const filters = readFilters(query);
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
                'Amount',
                'Network',
                'Status',
                'Forward',
                'Your reference',
                'Destination',
              ]}
              empty="No payments here yet."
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
    <tr>
      <td>
        <Time at={payment.created_at} />
      </td>
      <td>
        <AppLink to="payment" id={payment.id}>
          <PaymentRefText paymentRef={payment.ref} />
        </AppLink>
      </td>
      <td>{kindLabel(payment.kind)}</td>
      <td>
        <AskedAmount payment={payment} />
      </td>
      <td>
        <Network id={payment.network} />
      </td>
      <td>
        <StatusBadge payment={payment} />
      </td>
      <td>{forwardLabel(payment.settlement_status)}</td>
      <td>{payment.owner?.reference_id}</td>
      <td>
        <DestinationFlag check={check} />
      </td>
    </tr>
  );
}

function FilterForm({ filters }: { readonly filters: PaymentFilters }): ReactElement {
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const [draft, setDraft] = useState(filters);
  const [mistake, setMistake] = useState<string>();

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
    onChange: (value: string) => {
      setDraft({ ...draft, [name]: value });
    },
  });
  const networks = openNetworks(registry, testMode).map(({ caip2, name }) => ({
    value: caip2,
    label: name,
  }));

  return (
    <form
      className="zk-stack zk-stack--sm"
      onSubmit={(event) => {
        event.preventDefault();
        void search();
      }}
    >
      <div className="zk-inline-form">
        <TextField
          label="Search"
          {...fieldFor('q')}
          hint="A payment ref, your reference, an id, a payment address or a transaction hash. A payment ref finds a payment in zkpay. To recover funds you need the whole id."
        />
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
        <DateField label="Created from" {...fieldFor('created_from')} />
        <DateField label="Created to" {...fieldFor('created_to')} />
        <Button variant="primary" type="submit">
          Search
        </Button>
      </div>
      <ErrorNotice message={mistake} />
    </form>
  );
}
