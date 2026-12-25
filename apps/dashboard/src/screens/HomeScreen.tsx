import { Button } from '@zkpay/ui';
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
    <>
      <Page
        title={testMode ? 'Home, test mode' : 'Home'}
        intro="The contract sends the money from each payment address straight to your address. zkpay never holds or controls it."
        action={
          <AppLink to="newLink" buttonVariant="primary">
            Create payment link
          </AppLink>
        }
      />
      <div className="zk-kpi-grid">
        <CountCard
          label={`Payments created in ${String(DAYS_SHOWN)} days`}
          to="payments"
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, created_from: since }, signal })
          }
        />
        <CountCard
          label={`Forwards in ${String(DAYS_SHOWN)} days`}
          to="forwards"
          load={(signal) => client.get('/v2/forwards', { query: { ...query, from: since }, signal })}
        />
        <CountCard
          label="Needs attention"
          to="exceptions"
          load={(signal) =>
            client.get('/v2/payments', { query: { ...query, exception: 'any' }, signal })
          }
        />
        <div className="zk-kpi-card">
          <AppLink to="destinations" className="zk-kpi-card__label">
            Active destinations
          </AppLink>
          <span className="zk-kpi-card__value">{active}</span>
        </div>
      </div>
      <section className="zk-card zk-stack">
        <h2>Quick actions</h2>
        <div className="zk-row">
          <AppLink to="forwards" buttonVariant="secondary">
            Money that reached you
          </AppLink>
          <AppLink to="recoveryKit" buttonVariant="secondary">
            Download the recovery kit
          </AppLink>
        </div>
      </section>
    </>
  );
}

interface CountCardProps {
  readonly label: string;
  readonly to: RouteName;
  readonly load: (signal: AbortSignal) => Promise<Counted>;
}

function CountCard({ label, to, load }: CountCardProps): ReactElement {
  const { state, reload } = useLoad(to, load);
  return (
    <div className="zk-kpi-card">
      <AppLink to={to} className="zk-kpi-card__label">
        {label}
      </AppLink>
      {state.status === 'failed' ? (
        <>
          <ErrorNotice message={state.message} />
          <Button onClick={() => void reload()}>Try again</Button>
        </>
      ) : (
        <span className="zk-kpi-card__value" role="status">
          {state.status === 'loading' ? '...' : countOf(state.data)}
        </span>
      )}
    </div>
  );
}

function countOf({ data, next_cursor: next }: Counted): string {
  return `${String(data.length)}${next === null ? '' : '+'}`;
}
