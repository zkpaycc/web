import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon } from 'lucide-react';
import { useEffect, type ReactElement } from 'react';
import { useLocation, type RouteName } from '../router.ts';
import { AppLink } from './AppLink.tsx';

export interface PagerProps {
  readonly to: RouteName;
  readonly id?: string;
  readonly next: string | null;
}

/** Tracks visited cursors per route + filter string so "Previous" steps back one page cleanly. */
const historyByScope = new Map<string, string[]>();

function scopeKey(to: RouteName, id: string, testMode: boolean, filters: Record<string, string>): string {
  const sorted = Object.entries(filters)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return `${String(testMode)}:${to}:${id}:${sorted}`;
}

export function Pager({ to, id = '', next }: PagerProps): ReactElement | null {
  const { query, testMode } = useLocation();
  const { cursor, ...filters } = Object.fromEntries(query);
  const scope = scopeKey(to, id, testMode, filters);

  useEffect(() => {
    const stack = historyByScope.get(scope) ?? [];
    if (cursor === undefined) {
      historyByScope.set(scope, []);
      return;
    }
    const existing = stack.indexOf(cursor);
    if (existing >= 0) {
      historyByScope.set(scope, stack.slice(0, existing + 1));
    } else {
      historyByScope.set(scope, [...stack, cursor]);
    }
  }, [scope, cursor]);

  if (cursor === undefined && next === null) return null;

  const stack = historyByScope.get(scope) ?? [];
  const index = cursor === undefined ? -1 : stack.indexOf(cursor);
  const previousCursor = index > 0 ? stack[index - 1] : undefined;
  const previousQuery = previousCursor === undefined ? filters : { ...filters, cursor: previousCursor };

  return (
    <nav className="flex flex-wrap items-center justify-between gap-2 pt-2" aria-label="Pages">
      <div className="flex flex-wrap items-center gap-2">
        {cursor === undefined ? null : (
          <>
            {previousCursor === undefined ? null : (
              <AppLink to={to} id={id} query={previousQuery} buttonVariant="outline" buttonSize="sm">
                <ChevronLeftIcon />
                Previous
              </AppLink>
            )}
            <AppLink to={to} id={id} query={filters} buttonVariant="outline" buttonSize="sm">
              <ChevronsLeftIcon />
              Newest
            </AppLink>
          </>
        )}
      </div>
      {next === null ? null : (
        <AppLink to={to} id={id} query={{ ...filters, cursor: next }} buttonVariant="outline" buttonSize="sm">
          Older
          <ChevronRightIcon />
        </AppLink>
      )}
    </nav>
  );
}
