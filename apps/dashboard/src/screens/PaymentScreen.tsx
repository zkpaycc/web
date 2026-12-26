import { Banner, Link, PaymentRefText, stateTone } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { addressOf } from '../accounts.ts';
import type { Payment } from '../api/types.ts';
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
  const { tone, icon } = stateTone(payment.status);
  return (
    <>
      <Page title={`Payment ${payment.ref}`}>
        <Banner tone={tone} icon={icon}>
          <strong>{label}</strong> {meaning}
        </Banner>
        <Facts
          rows={[
            ['Asked for', <AskedAmount key="asked" payment={payment} />],
            ['Arrived', <Arrived key="arrived" payment={payment} />],
            ['Forward', forwardLabel(payment.settlement_status)],
            ['Kind', kindLabel(payment.kind)],
            ['Network', <Network key="network" id={payment.network} />],
            ['Created', <Time key="created" at={payment.created_at} />],
            ['Payment ref', <PaymentRefText key="ref" paymentRef={payment.ref} />],
            ['Your reference', payment.owner?.reference_id ?? 'None'],
            ['Destination', <DestinationFlag key="destination" check={check} />],
          ]}
        />
        <ResolutionActions payment={payment} onSaved={setSaved} />
      </Page>
      <Transfers payment={payment} />
      <RefundPanel payment={payment} onSaved={setSaved} />
      <section className="zk-card zk-stack">
        <h2>Share it</h2>
        {check.status === 'mine' ? (
          <>
            <ShareSheet terms={check.terms} />
            <ExplorerLinks id={check.terms.id} />
          </>
        ) : (
          <ErrorNotice message={`Don't share or pay this payment. ${check.reason}`} />
        )}
      </section>
    </>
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
  return (
    <div className="zk-row">
      <Link href={recordLink(payHost, id)} external>
        Open in explorer
      </Link>
      <Link href={forwardLink(payHost, id)} external>
        Forward or recover without zkpay
      </Link>
    </div>
  );
}

function Transfers({ payment }: { readonly payment: Payment }): ReactElement {
  const { transfers, settlements } = payment;
  return (
    <section className="zk-card zk-stack">
      <h2>What arrived</h2>
      <Table
        caption="Transfers to the payment address"
        columns={['Time', 'Amount', 'Network', 'From', 'State', 'Transaction']}
        empty="Nothing has arrived yet."
      >
        {transfers.map((transfer, index) => (
          <tr key={`${transfer.tx_hash} ${String(index)}`}>
            <td>
              <Time at={transfer.block_time} />
            </td>
            <td>
              <Amount asset={transfer.asset} amount={transfer.amount} />
            </td>
            <td>
              <Network id={transfer.network} />
            </td>
            <td>{transfer.from === null ? 'Unknown' : <Code>{addressOf(transfer.from)}</Code>}</td>
            <td>{transfer.status === 'confirmed' ? 'Final' : 'Not final yet'}</td>
            <td>
              <TransactionLink network={transfer.network} hash={transfer.tx_hash} />
            </td>
          </tr>
        ))}
      </Table>
      <h2>What was sent to you</h2>
      <Table
        caption="Forwards to your address"
        columns={['Time', 'You got', 'Fee', 'Forwarded by', 'State', 'Transaction']}
        empty="Nothing was forwarded yet."
      >
        {settlements.map((forward, index) => (
          <tr key={`${forward.tx_hash} ${String(index)}`}>
            <td>
              <Time at={forward.block_time} />
            </td>
            <td>
              <Amount asset={forward.asset} amount={forward.merchant_amount} />
            </td>
            <td>
              <Amount asset={forward.asset} amount={forward.fee_amount} />
            </td>
            <td>
              <ForwardedBy network={forward.network} wallet={forward.swept_by} />
            </td>
            <td>{forward.kind === 'deferred' ? 'Could not be forwarded' : 'Sent'}</td>
            <td>
              <TransactionLink network={forward.network} hash={forward.tx_hash} />
            </td>
          </tr>
        ))}
      </Table>
    </section>
  );
}
