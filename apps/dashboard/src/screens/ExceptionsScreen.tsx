import { Badge } from '@zkpay/ui/components/badge';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { SelectField } from '@zkpay/ui/components/select-field';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { CircleCheckIcon } from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Pager } from '../components/Pager.tsx';
import { Table } from '../components/Table.tsx';
import { Amount, Code, Time } from '../components/values.tsx';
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
      <Card size="sm" className="max-w-xs">
        <CardContent>
          <SelectField
            label="Show"
            value={exception}
            options={[{ value: 'any', label: 'All' }, ...EXCEPTION_OPTIONS]}
            onValueChange={(next) => {
              navigate({ to: 'exceptions', query: { exception: next === 'any' ? '' : next } });
            }}
          />
        </CardContent>
      </Card>
      <Loaded loading={page}>
        {({ rows, next }) => (
          <>
            <Table
              caption="Payments that need a decision, the newest first"
              columns={[
                'Created',
                'Ref',
                'What happened',
                { label: 'Asked for', align: 'end' },
                { label: 'Arrived', align: 'end' },
                'Decision',
              ]}
              empty="Nothing needs a decision."
              emptyHint="Partial, overpaid, late, wrong-asset, and wrong-network payments appear here when they need attention."
              emptyIcon={<CircleCheckIcon />}
              mobileCards={rows.map((row) => (
                <ExceptionCard key={row.payment.id} {...row} />
              ))}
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
    <TableRow>
      <TableCell className="text-muted-foreground">
        <Time at={payment.created_at} />
      </TableCell>
      <TableCell>
        <AppLink to="payment" id={payment.id} standalone>
          <Code>{payment.ref}</Code>
        </AppLink>
      </TableCell>
      <TableCell className="max-w-md">
        <div className="flex flex-col gap-1.5">
          {payment.exceptions.map((name) => {
            const { label, meaning } = wordsForException(name);
            return (
              <p key={name} className="text-sm text-pretty">
                <Badge variant="warning" className="me-1.5 align-middle">
                  {label}
                </Badge>
                <span className="text-muted-foreground">{meaning}</span>
              </p>
            );
          })}
          {check.status === 'mine' ? null : <DestinationFlag check={check} />}
        </div>
      </TableCell>
      <TableCell className="text-end">
        <AskedAmount payment={payment} />
      </TableCell>
      <TableCell className="text-end font-medium">
        <Amount asset={payment.asset} amount={payment.received.confirmed} />
      </TableCell>
      <TableCell>
        <div className="flex flex-col items-start gap-2">
          <ResolutionActions payment={payment} onSaved={setPayment} />
          <AppLink to="payment" id={payment.id} standalone className="inline-flex min-h-11 items-center text-xs">
            See it or pay it back
          </AppLink>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ExceptionCard({ payment: loadedPayment, check }: CheckedPayment): ReactElement {
  const [payment, setPayment] = useState(loadedPayment);
  return (
    <Card size="sm" role="listitem">
      <CardContent className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <AppLink to="payment" id={payment.id} standalone>
            <Code>{payment.ref}</Code>
          </AppLink>
          <span className="text-xs text-muted-foreground">
            <Time at={payment.created_at} />
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          {payment.exceptions.map((name) => {
            const { label, meaning } = wordsForException(name);
            return (
              <div key={name} className="flex flex-col gap-1">
                <Badge variant="warning">{label}</Badge>
                <p className="text-xs text-pretty text-muted-foreground">{meaning}</p>
              </div>
            );
          })}
          {check.status === 'mine' ? null : <DestinationFlag check={check} />}
        </div>
        <div className="grid grid-cols-2 gap-3 border-t pt-2.5 text-xs">
          <div>
            <span className="block text-muted-foreground">Asked for</span>
            <AskedAmount payment={payment} />
          </div>
          <div>
            <span className="block text-muted-foreground">Arrived</span>
            <span className="font-medium">
              <Amount asset={payment.asset} amount={payment.received.confirmed} />
            </span>
          </div>
        </div>
        <div className="flex flex-col items-start gap-2 border-t pt-3">
          <ResolutionActions payment={payment} onSaved={setPayment} />
          <AppLink to="payment" id={payment.id} standalone className="inline-flex min-h-11 items-center text-xs">
            See it or pay it back
          </AppLink>
        </div>
      </CardContent>
    </Card>
  );
}
