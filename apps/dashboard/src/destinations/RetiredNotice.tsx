import { Banner, PaymentRefText } from '@zkpay/ui';
import type { ReactElement } from 'react';
import { addressOf, shortAddress } from '../accounts.ts';
import type { RetiredDestination } from '../api/types.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { kindLabel } from '../payments/wording.ts';

/** What is still out there and pays an address that was just retired. */
export function RetiredNotice({
  destination,
  reusable_payments: { total, data },
}: RetiredDestination): ReactElement {
  return (
    <div role="status" className="zk-stack">
      <Banner tone="success" icon="check">
        <Code>{shortAddress(addressOf(destination))}</Code> is retired. No new link can use it.
      </Banner>
      {total === 0 ? null : (
        <>
          <h2>Links that still pay it</h2>
          <p>
            {total === 1 ? 'One link' : `${String(total)} links`} can be paid again and again. Send
            your customers new links, and print new stickers.
            {total > data.length ? ` These are the newest ${String(data.length)}.` : ''}
          </p>
          <Table caption="Reusable links to the retired address" columns={['Ref', 'Kind', 'Your reference', 'Created']} empty="">
            {data.map((payment) => (
              <tr key={payment.id}>
                <td>
                  <AppLink to="payment" id={payment.id}>
                    <PaymentRefText paymentRef={payment.ref} />
                  </AppLink>
                </td>
                <td>{kindLabel(payment.kind)}</td>
                <td>{payment.reference_id}</td>
                <td>
                  <Time at={payment.created_at} />
                </td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </div>
  );
}
