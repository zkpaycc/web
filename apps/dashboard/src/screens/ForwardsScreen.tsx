import { Disclosure, PaymentRefText, SelectField } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf, shortAddress } from '../accounts.ts';
import type { Forward } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { DownloadButton } from '../components/DownloadButton.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Amount, Code, Time, TransactionLink } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useLoad } from '../hooks/use-load.ts';
import { EXPORT_TIMEOUT_MS, exportRange } from '../payments/export-range.ts';
import { ForwardedBy, Network } from '../payments/parts.tsx';
import { openNetworks } from '../payments/registry.ts';
import { useLocation, useNavigate } from '../router.ts';

export default function ForwardsScreen(): ReactElement {
  const { client } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const navigate = useNavigate();
  const network = query.get('network') ?? '';
  const filters = { livemode: !testMode, network };
  const page = useLoad(query.toString(), (signal) =>
    client.get('/v2/forwards', {
      query: { ...filters, cursor: query.get('cursor') ?? undefined },
      signal,
    }),
  );
  return (
    <Page
      title="Forwards"
      intro="Every transaction that sent money to your address. One can carry the money of many payments."
      action={
        <DownloadButton
          label="Download the last 366 days (CSV)"
          fileName={`zkpay-forwards${testMode ? '-test' : ''}.csv`}
          load={() =>
            client.getFile('/v2/forwards', {
              query: { ...filters, ...exportRange(), format: 'csv' },
              timeoutMs: EXPORT_TIMEOUT_MS,
            })
          }
        />
      }
    >
      <SelectField
        label="Network"
        value={network}
        options={[
          { value: '', label: 'All' },
          ...openNetworks(registry, testMode).map(({ caip2, name }) => ({
            value: caip2,
            label: name,
          })),
        ]}
        onChange={(next) => {
          navigate({ to: 'forwards', query: { network: next } });
        }}
      />
      <Loaded loading={page}>
        {({ data, next_cursor: next }) => (
          <>
            <Table
              caption="Forwards, the newest first"
              columns={[
                'Time',
                'Network',
                'Sent to',
                'You got',
                'Fee',
                'Before the fee',
                'Payments',
                'Forwarded by',
                'Transaction',
              ]}
              empty="Nothing was forwarded yet."
            >
              {data.map((forward) => (
                <ForwardRow
                  key={`${forward.tx_hash} ${forward.asset} ${forward.destination}`}
                  forward={forward}
                />
              ))}
            </Table>
            <Pager to="forwards" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

function ForwardRow({ forward }: { readonly forward: Forward }): ReactElement {
  const { network, asset, payments } = forward;
  return (
    <tr>
      <td>
        <Time at={forward.block_time} />
      </td>
      <td>
        <Network id={network} />
      </td>
      <td>
        <Code>{shortAddress(addressOf(forward.destination))}</Code>
      </td>
      <td>
        <Amount asset={asset} amount={forward.net_amount} />
      </td>
      <td>
        <Amount asset={asset} amount={forward.fee_amount} />
      </td>
      <td>
        <Amount asset={asset} amount={forward.gross_amount} />
      </td>
      <td>
        <Disclosure label={payments.length === 1 ? '1 payment' : `${String(payments.length)} payments`}>
          <ul>
            {payments.map((payment) => (
              <li key={payment.id}>
                <AppLink to="payment" id={payment.id}>
                  <PaymentRefText paymentRef={payment.ref} />
                </AppLink>{' '}
                <Amount asset={asset} amount={payment.merchant_amount} />, fee{' '}
                <Amount asset={asset} amount={payment.fee_amount} />
                {payment.reference_id === null ? null : `, ${payment.reference_id}`}
              </li>
            ))}
          </ul>
        </Disclosure>
      </td>
      <td>
        <ForwardedBy network={network} wallet={forward.swept_by} />
      </td>
      <td>
        <TransactionLink network={network} hash={forward.tx_hash} />
      </td>
    </tr>
  );
}
