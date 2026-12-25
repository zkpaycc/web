import { useCallback, useMemo, useSyncExternalStore } from 'react';

const ROUTES = {
  signIn: '/signin',
  onboarding: '/onboarding',
  home: '/',
  payments: '/payments',
  payment: '/payments/:id',
  forwards: '/forwards',
  exceptions: '/exceptions',
  links: '/links',
  newLink: '/links/new',
  webhooks: '/webhooks',
  webhook: '/webhooks/:id',
  apiKeys: '/developers/keys',
  destinations: '/settings/destinations',
  destinationHistory: '/settings/destinations/history',
  team: '/settings/team',
  acceptInvite: '/settings/team/accept',
  paymentSettings: '/settings/payments',
  recoveryKit: '/settings/recovery-kit',
} as const;

export type RouteName = keyof typeof ROUTES;

export interface Location {
  readonly name: RouteName | 'notFound';
  /** Names one payment or one endpoint. Empty on the other pages. */
  readonly id: string;
  readonly query: URLSearchParams;
  readonly testMode: boolean;
}

export interface Target {
  readonly to: RouteName;
  readonly id?: string;
  readonly query?: Readonly<Record<string, string | undefined>>;
}

const TEST_PREFIX = /^\/test(?=\/|$)/;

export function parseLocation(pathname: string, search: string): Location {
  const query = new URLSearchParams(search);
  const testMode = TEST_PREFIX.test(pathname);
  const path = pathname.replace(TEST_PREFIX, '').replace(/\/$/, '') || '/';
  for (const [name, pattern] of Object.entries(ROUTES)) {
    const id = matchedId(pattern, path);
    if (id !== undefined) return { name: name as RouteName, id, query, testMode };
  }
  return { name: 'notFound', id: '', query, testMode };
}

function matchedId(pattern: string, path: string): string | undefined {
  if (pattern === path) return '';
  const [parent] = pattern.split(':id');
  if (parent === undefined || parent === pattern || !path.startsWith(parent)) return undefined;
  const id = path.slice(parent.length);
  if (id.includes('/')) return undefined;
  try {
    return decodeURIComponent(id);
  } catch {
    return undefined;
  }
}

export function hrefOf({ to, id = '', query = {} }: Target, testMode: boolean): string {
  const path = ROUTES[to].replace(':id', encodeURIComponent(id));
  const filled = Object.entries(query).filter(
    (entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== '',
  );
  const search = filled.length === 0 ? '' : `?${new URLSearchParams(filled).toString()}`;
  return `${testMode ? '/test' : ''}${testMode && path === '/' ? '' : path}${search}`;
}

export function openHref(href: string, { replace = false } = {}): void {
  if (replace) window.history.replaceState(null, '', href);
  else window.history.pushState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

function onLocationChange(changed: () => void): () => void {
  window.addEventListener('popstate', changed);
  return () => {
    window.removeEventListener('popstate', changed);
  };
}

export function useLocation(): Location {
  const pathname = useSyncExternalStore(onLocationChange, () => window.location.pathname);
  const search = useSyncExternalStore(onLocationChange, () => window.location.search);
  return useMemo(() => parseLocation(pathname, search), [pathname, search]);
}

/** Opens a page of the app in the mode, live or test, that is on. */
export function useNavigate(): (target: Target, options?: { readonly replace?: boolean }) => void {
  const { testMode } = useLocation();
  return useCallback(
    (target, options) => {
      openHref(hrefOf(target, testMode), options);
    },
    [testMode],
  );
}
