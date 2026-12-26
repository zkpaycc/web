import { CopyButton, PaymentRefText } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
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
      action={
        <AppLink to="newLink" buttonVariant="primary">
          New link
        </AppLink>
      }
    >
      <Loaded loading={page}>
        {({ rows, next }) => (
          <>
            <Table
              caption="Payment links, the newest first"
              columns={['Ref', 'Kind', 'Amount', 'Network', 'Status', 'Checkout link']}
              empty="No payment links yet."
            >
              {rows.map(({ payment, check }) => (
                <tr key={payment.id}>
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
                  <td>
                    {check.status === 'mine' ? (
                      <CopyButton value={checkoutLink(payHost, payment.id)} label="Copy checkout link" />
                    ) : (
                      <DestinationFlag check={check} />
                    )}
                  </td>
                </tr>
              ))}
            </Table>
            <Pager to="links" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}
