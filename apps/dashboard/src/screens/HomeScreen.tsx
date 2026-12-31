import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  DownloadIcon,
  PlusIcon,
  ReceiptIcon,
  WalletIcon,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactElement } from 'react';
import { useAccount } from '../account/account.ts';
import { AppLink } from '../components/AppLink.tsx';
import { ErrorNotice } from '../components/ErrorNotice.tsx';
import { Loaded } from '../components/Loaded.tsx';
import { Page } from '../components/Page.tsx';
import { Table } from '../components/Table.tsx';
import { Code, Time } from '../components/values.tsx';
import { useConfig } from '../config.ts';
import { useLoad } from '../hooks/use-load.ts';
import { loadPayments } from '../payments/load-payments.ts';
import { AskedAmount, Network, StatusBadge } from '../payments/parts.tsx';
import { kindLabel } from '../payments/wording.ts';
import { useLocation, type Target } from '../router.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_SHOWN = 7;
/** The most that one page of the API holds. */
const MOST_COUNTED = 100;
const RECENT_LIMIT = 5;

interface Counted {
  readonly data: readonly unknown[];
  readonly next_cursor: string | null;
}

export function HomeScreen(): ReactElement {
  const { client, destinations, isOwner } = useAccount();
  const { registry } = useConfig();
  const { testMode } = useLocation();
  const livemode = !testMode;
  const [since] = useState(() => new Date(Date.now() - DAYS_SHOWN * DAY_MS).toISOString());
  const query = { livemode, limit: MOST_COUNTED };
  const active = destinations.filter(
    (row) => row.status === 'active' && row.livemode === livemode,
  ).length;
  const needsLiveSetup = livemode && isOwner && active === 0;
  const recent = useLoad(`recent-${String(testMode)}`, (signal) =>
    loadPayments(
      { client, destinations, registry },
      { livemode: !testMode, limit: RECENT_LIMIT },
      signal,
    ),
  );

  return (
    <Page
      title={testMode ? 'Home, test mode' : 'Home'}
      intro="The contract sends the money from each payment address straight to your address. zkpay never holds or controls it."
      action={
        <AppLink to="newPayment" buttonVariant={needsLiveSetup ? 'outline' : 'default'}>
          <PlusIcon />
          New payment
        </AppLink>
      }
    >
      {needsLiveSetup ? (
        <Card>
          <CardHeader>
            <CardTitle>Set your live destinations before taking real payments</CardTitle>
            <CardDescription>
              Test destinations stay separate in test mode. Add a cold wallet, hardware wallet or
              multisig for each live network you plan to accept.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div>
              <AppLink to="destinations" testMode={false} buttonVariant="default">
                Set live destinations
                <ArrowRightIcon />
              </AppLink>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <section aria-label="At a glance" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <CountCard
          label={`Payments created in ${String(DAYS_SHOWN)} days`}
          target={{ to: 'payments' }}
          Icon={ReceiptIcon}
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, created_from: since }, signal })
          }
        />
        <CountCard
          label="Needs attention"
          target={{ to: 'payments', query: { exception: 'any' } }}
          Icon={AlertTriangleIcon}
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, exception: 'any' }, signal })
          }
        />
        <Card size="sm" className="transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/40 hover:shadow-stage">
          <CardContent className="relative gap-3">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-e-4 top-0 flex items-center justify-center text-muted-foreground lg:size-8 lg:rounded-lg lg:bg-muted"
            >
              <WalletIcon className="size-4" />
            </span>
            <AppLink
              to="destinations"
              standalone
              className="pe-6 text-sm font-medium text-muted-foreground no-underline hover:text-foreground hover:underline lg:pe-10"
            >
              Active destinations
            </AppLink>
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{active}</span>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Recent payments</CardTitle>
            <CardDescription>Your latest five payments and channels.</CardDescription>
          </div>
          <AppLink to="payments" buttonVariant="outline" buttonSize="sm">
            View all
            <ArrowRightIcon />
          </AppLink>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Loaded loading={recent}>
            {({ rows }) => (
              <Table
                framed={false}
                caption="Latest five payments"
                columns={['Payment', 'Type', { label: 'Amount', align: 'end' }, 'Network', 'Status']}
                empty="No payments yet."
                emptyHint="Create a payment and share its checkout link with a customer."
                emptyIcon={<ReceiptIcon />}
                mobileCards={rows.map(({ payment }) => (
                  <div key={payment.id} role="listitem" className="flex flex-col gap-2 border-t px-4 py-3 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <AppLink to="payment" id={payment.id} standalone className="font-medium">
                        {payment.owner?.reference_id ?? <Code>{payment.ref}</Code>}
                      </AppLink>
                      <StatusBadge payment={payment} />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">
                        <AskedAmount payment={payment} />
                      </span>
                      <Network id={payment.network} />
                    </div>
                  </div>
                ))}
              >
                {rows.map(({ payment }) => (
                  <TableRow key={payment.id} className="transition-colors hover:bg-muted/50">
                    <TableCell className="min-w-0">
                      <AppLink to="payment" id={payment.id} standalone className="font-medium">
                        {payment.owner?.reference_id ?? <Code>{payment.ref}</Code>}
                      </AppLink>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        {payment.owner?.reference_id == null ? null : <Code>{payment.ref}</Code>}
                        <Time at={payment.created_at} />
                      </div>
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
                  </TableRow>
                ))}
              </Table>
            )}
          </Loaded>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Quick actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AppLink
              to="payments"
              query={{ exception: 'any' }}
              className="group/action flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-background p-4 transition-[color,background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-accent"
            >
              <div className="flex min-w-0 items-start gap-3">
                <AlertTriangleIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">Payments that need attention</span>
                  <span className="text-xs text-muted-foreground">
                    Wrong amount, coin or network, late, or not forwarded.
                  </span>
                </div>
              </div>
              <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-hover/action:translate-x-0.5 rtl:group-hover/action:-translate-x-0.5" />
            </AppLink>
            <AppLink
              to="recoveryKit"
              className="group/action flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-background p-4 transition-[color,background-color,border-color] duration-150 ease-out hover:border-primary/40 hover:bg-accent"
            >
              <div className="flex min-w-0 items-start gap-3">
                <DownloadIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Download the recovery kit
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Your payments, and how to collect them without zkpay.
                  </span>
                </div>
              </div>
              <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 ease-out group-hover/action:translate-x-0.5 rtl:group-hover/action:-translate-x-0.5" />
            </AppLink>
          </div>
        </CardContent>
      </Card>
    </Page>
  );
}

interface CountCardProps {
  readonly label: string;
  readonly target: Target;
  readonly Icon: LucideIcon;
  readonly load: (signal: AbortSignal) => Promise<Counted>;
}

function CountCard({ label, target, Icon, load }: CountCardProps): ReactElement {
  const { state, reload } = useLoad(`${target.to}:${JSON.stringify(target.query ?? {})}`, load);
  return (
    <Card size="sm" className="transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/40 hover:shadow-stage">
      <CardContent className="relative gap-3">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-e-4 top-0 flex items-center justify-center text-muted-foreground lg:size-8 lg:rounded-lg lg:bg-muted"
        >
          <Icon className="size-4" />
        </span>
        <AppLink
          to={target.to}
          {...(target.query === undefined ? {} : { query: target.query })}
          standalone
          className="pe-6 text-sm font-medium text-muted-foreground no-underline hover:text-foreground hover:underline lg:pe-10"
        >
          {label}
        </AppLink>
        {state.status === 'failed' ? (
          <div className="flex flex-col items-start gap-2">
            <ErrorNotice message={state.message} />
            <Button variant="outline" size="sm" onClick={() => void reload()}>
              Try again
            </Button>
          </div>
        ) : state.status === 'loading' ? (
          <div role="status" className="flex items-center">
            <span className="sr-only">Loading...</span>
            <Skeleton className="h-9 w-16" />
          </div>
        ) : (
          <span className="text-3xl font-semibold tracking-tight tabular-nums" role="status">
            {countOf(state.data)}
          </span>
        )}
      </CardContent>
    </Card>
  );
}

function countOf({ data, next_cursor: next }: Counted): string {
  return `${String(data.length)}${next === null ? '' : '+'}`;
}
