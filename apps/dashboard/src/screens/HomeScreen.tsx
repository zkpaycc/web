import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@zkpay/ui/components/card';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import {
  AlertTriangleIcon,
  ArrowLeftRightIcon,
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
import { Page } from '../components/Page.tsx';
import { useLoad } from '../hooks/use-load.ts';
import { useLocation, type RouteName } from '../router.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_SHOWN = 7;
/** The most that one page of the API holds. */
const MOST_COUNTED = 100;

interface Counted {
  readonly data: readonly unknown[];
  readonly next_cursor: string | null;
}

export function HomeScreen(): ReactElement {
  const { client, destinations } = useAccount();
  const { testMode } = useLocation();
  const [since] = useState(() => new Date(Date.now() - DAYS_SHOWN * DAY_MS).toISOString());
  const query = { livemode: !testMode, limit: MOST_COUNTED };
  const active = destinations.filter(({ status }) => status === 'active').length;
  return (
    <Page
      title={testMode ? 'Home, test mode' : 'Home'}
      intro="The contract sends the money from each payment address straight to your address. zkpay never holds or controls it."
      action={
        <AppLink to="newLink" buttonVariant="default">
          <PlusIcon />
          Create payment link
        </AppLink>
      }
    >
      <section aria-label="Overview metrics" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CountCard
          label={`Payments created in ${String(DAYS_SHOWN)} days`}
          to="payments"
          Icon={ReceiptIcon}
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, created_from: since }, signal })
          }
        />
        <CountCard
          label={`Forwards in ${String(DAYS_SHOWN)} days`}
          to="forwards"
          Icon={ArrowLeftRightIcon}
          load={(signal) => client.get('/v2/forwards', { query: { ...query, from: since }, signal })}
        />
        <CountCard
          label="Needs attention"
          to="exceptions"
          Icon={AlertTriangleIcon}
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, exception: 'any' }, signal })
          }
        />
        <Card size="sm">
          <CardContent className="relative gap-3">
            <WalletIcon
              aria-hidden="true"
              className="pointer-events-none absolute inset-e-4 top-0 size-4 text-muted-foreground"
            />
            <AppLink
              to="destinations"
              standalone
              className="pe-6 text-sm font-medium text-muted-foreground no-underline hover:text-foreground hover:underline"
            >
              Active destinations
            </AppLink>
            <span className="text-3xl font-semibold tracking-tight tabular-nums">{active}</span>
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Quick actions</CardTitle>
          <CardDescription>Jump straight to your ledger, settings, or offline recovery tools.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <AppLink
              to="forwards"
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-background p-4 transition-colors hover:bg-accent"
            >
              <div className="flex min-w-0 items-start gap-3">
                <ArrowLeftRightIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">Money that reached you</span>
                  <span className="text-xs text-muted-foreground">
                    Inspect forwarded transactions and export CSV reports.
                  </span>
                </div>
              </div>
              <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </AppLink>
            <AppLink
              to="recoveryKit"
              className="flex min-h-11 items-center justify-between gap-3 rounded-xl border bg-background p-4 transition-colors hover:bg-accent"
            >
              <div className="flex min-w-0 items-start gap-3">
                <DownloadIcon className="mt-0.5 size-5 shrink-0 text-primary" />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    Download the recovery kit
                  </span>
                  <span className="text-xs text-muted-foreground">
                    Keep an offline copy of your payment records and recovery steps.
                  </span>
                </div>
              </div>
              <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground" />
            </AppLink>
          </div>
        </CardContent>
      </Card>
    </Page>
  );
}

interface CountCardProps {
  readonly label: string;
  readonly to: RouteName;
  readonly Icon: LucideIcon;
  readonly load: (signal: AbortSignal) => Promise<Counted>;
}

function CountCard({ label, to, Icon, load }: CountCardProps): ReactElement {
  const { state, reload } = useLoad(to, load);
  return (
    <Card size="sm">
      <CardContent className="relative gap-3">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute inset-e-4 top-0 size-4 text-muted-foreground"
        />
        <AppLink
          to={to}
          standalone
          className="pe-6 text-sm font-medium text-muted-foreground no-underline hover:text-foreground hover:underline"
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
