import { PaymentRefText, SelectField } from '@zkpay/ui';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Amount, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useLoad } from '../hooks/use-load.ts';
import { loadPayments, type CheckedPayment } from '../payments/load-payments.ts';
import { AskedAmount, DestinationFlag } from '../payments/parts.tsx';
import { ResolutionActions } from '../payments/ResolutionActions.tsx';
import { EXCEPTION_OPTIONS, isException, wordsForException } from '../payments/wording.ts';
import { useLocation, useNavigate } from '../router.ts';

export default function ExceptionsScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { registry } = useConfig();
  const { query, testMode } = useLocation();
  const navigate = useNavigate();
  const asked = query.get('exception') ?? '';
  const exception = isException(asked) ? asked : 'any';
  const page = useLoad(query.toString(), (signal) =>
    loadPayments(
      { client, destinations, registry },
      { exception, livemode: !testMode, cursor: query.get('cursor') ?? undefined },
      signal,
    ),
  );
  return (
    <Page
      title="Exceptions"
      intro="Payments that did not go as you asked. Decide what to do with each one."
    >
      <SelectField
        label="Show"
        value={exception}
        options={[{ value: 'any', label: 'All' }, ...EXCEPTION_OPTIONS]}
        onChange={(next) => {
          navigate({ to: 'exceptions', query: { exception: next === 'any' ? '' : next } });
        }}
      />
      <Loaded loading={page}>
        {({ rows, next }) => (
          <>
            <Table
              caption="Payments that need a decision, the newest first"
              columns={['Created', 'Ref', 'What happened', 'Asked for', 'Arrived', 'Decision']}
              empty="Nothing needs a decision."
            >
              {rows.map((row) => (
                <ExceptionRow key={row.payment.id} {...row} />
              ))}
            </Table>
            <Pager to="exceptions" next={next} />
          </>
        )}
      </Loaded>
    </Page>
  );
}

/** Stays in its place after the decision, so that it can be undone. */
function ExceptionRow({ payment: loadedPayment, check }: CheckedPayment): ReactElement {
  const [payment, setPayment] = useState(loadedPayment);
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
      <td>
        {payment.exceptions.map((name) => {
          const { label, meaning } = wordsForException(name);
          return (
            <p key={name}>
              <strong>{label}</strong> {meaning}
            </p>
          );
        })}
        {check.status === 'mine' ? null : <DestinationFlag check={check} />}
      </td>
      <td>
        <AskedAmount payment={payment} />
      </td>
      <td>
        <Amount asset={payment.asset} amount={payment.received.confirmed} />
      </td>
      <td>
        <ResolutionActions payment={payment} onSaved={setPayment} />
        <AppLink to="payment" id={payment.id}>
          See it or pay it back
        </AppLink>
      </td>
    </tr>
  );
}
