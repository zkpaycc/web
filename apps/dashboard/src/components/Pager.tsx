import type { ReactElement } from 'react';
import { useLocation, type RouteName } from '../router.ts';
import { AppLink } from './AppLink.tsx';

export interface PagerProps {
  readonly to: RouteName;
  readonly id?: string;
  readonly next: string | null;
}

export function Pager({ to, id = '', next }: PagerProps): ReactElement | null {
  const { cursor, ...filters } = Object.fromEntries(useLocation().query);
  if (cursor === undefined && next === null) return null;
  return (
    <nav className="zk-row" aria-label="Pages">
      {cursor === undefined ? null : (
        <AppLink to={to} id={id} query={filters} buttonVariant="quiet">
          Newest
        </AppLink>
      )}
      {next === null ? null : (
        <AppLink to={to} id={id} query={{ ...filters, cursor: next }} buttonVariant="secondary">
          Older
        </AppLink>
      )}
    </nav>
  );
}
