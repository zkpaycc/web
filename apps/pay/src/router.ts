/** It sits in the fragment, so no server ever hears of it. */
export interface PayStateParams {
  readonly area?: 'forward' | undefined;
  readonly view?: 'export' | 'receipt' | undefined;
  /** The CAIP-2 name of a network. */
  readonly row?: string | undefined;
  readonly open: readonly string[];
  readonly mode?: 'merchant' | 'popup' | undefined;
  readonly opener?: string | undefined;
}

/** One type for each kind, so that a check of the kind narrows a route. */
type PageOf<Kind extends string> = Kind extends string
  ? { readonly kind: Kind; readonly state: PayStateParams }
  : never;

export type PayRoute =
  | PageOf<'home' | 'explorer_home' | 'create' | 'unsupported_order'>
  | (PageOf<'pay' | 'explorer_record'> & { readonly id: string })
  | (PageOf<'explorer_address'> & { readonly family: string; readonly address: string });

const VIEWS = ['export', 'receipt'] as const;
const MODES = ['merchant', 'popup'] as const;

function readState(query: string): PayStateParams {
  const params = new URLSearchParams(query);
  const open = params.get('open') ?? '';
  const mode = MODES.find((known) => known === params.get('mode'));
  const opener = mode === 'popup' ? (params.get('opener') ?? undefined) : undefined;
  return {
    area: params.get('area') === 'forward' || params.has('forward') ? 'forward' : undefined,
    view: VIEWS.find((known) => known === params.get('view')),
    row: params.get('row') ?? undefined,
    open: open.split(',').flatMap((part) => part.trim() || []),
    mode,
    opener,
  };
}

function writeState({ area, view, row, open = [], mode, opener }: Partial<PayStateParams>): string {
  const params = Object.entries({
    area,
    view,
    row,
    open: open.join(','),
    mode,
    opener: mode === 'popup' ? opener : undefined,
  });
  return new URLSearchParams(params.flatMap(([name, value]) => (value ? [[name, value]] : []))).toString();
}

function decodePart(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/** A QR code holds its link in capitals, which makes it smaller. An id in mixed case is damaged and stays as it is. */
function readId(text: string): string {
  const id = decodePart(text);
  return /[a-z]/.test(id) ? id : id.toLowerCase();
}

type RouteReader = (state: PayStateParams, first: string, second: string) => PayRoute;

const ROUTES: readonly (readonly [RegExp, RouteReader])[] = [
  [/^\/o(?:\/|$)/, (state) => ({ kind: 'unsupported_order', state })],
  [/^\/(?:new|create)$/, (state) => ({ kind: 'create', state })],
  [/^\/[pP]\/(.*?)\/*$/, (state, id) => ({ kind: 'pay', id: readId(id), state })],
  [/^\/[xX]\/?$/, (state) => ({ kind: 'explorer_home', state })],
  [
    /^\/x\/addr\/([^/]*)\/?(.*?)\/*$/,
    (state, family, address) => ({
      kind: 'explorer_address',
      family: decodePart(family),
      address: decodePart(address),
      state,
    }),
  ],
  [/^\/[xX]\/(.*?)\/*$/, (state, id) => ({ kind: 'explorer_record', id: readId(id), state })],
];

function readRoute(path: string, state: PayStateParams): PayRoute {
  for (const [pattern, read] of ROUTES) {
    const [match, first = '', second = ''] = pattern.exec(path) ?? [];
    if (match !== undefined) return read(state, first, second);
  }
  return { kind: 'home', state };
}

interface PageAddress {
  readonly path: string;
  readonly query: string;
  readonly isFragmentRoute: boolean;
}

/** A mirror keeps the whole address in the fragment, such as `#/x/<id>?area=forward`. */
function readAddress(pathname: string, hash: string): PageAddress {
  if (!hash.startsWith('#/')) return { path: pathname, query: hash.slice(1), isFragmentRoute: false };
  const [path = '', ...query] = hash.slice(1).split('?');
  return { path, query: query.join('?'), isFragmentRoute: true };
}

/** A mirror can sit in any folder, such as `/ipfs/<cid>/`, so its links hold only the fragment. */
export function formatPayHref(
  path: string,
  state: Partial<PayStateParams> | undefined,
  isFragmentRoute: boolean,
): string {
  const query = writeState(state ?? {});
  if (isFragmentRoute) return query === '' ? `#${path}` : `#${path}?${query}`;
  return query === '' ? path : `${path}#${query}`;
}

export interface ParsedLocation {
  readonly route: PayRoute;
  readonly isFragmentRoute: boolean;
  readonly canonicalHref?: string;
}

export function parsePayLocation(pathname: string, hash: string): ParsedLocation {
  const { path, query, isFragmentRoute } = readAddress(pathname, hash);
  const route = readRoute(path, readState(query));
  const isShortForm = /^\/[PX]\//.test(path) || query === 'forward';
  if (!isShortForm || !('id' in route)) return { route, isFragmentRoute };
  const page = route.kind === 'pay' ? '/p' : '/x';
  return { route, isFragmentRoute, canonicalHref: formatPayHref(`${page}/${route.id}`, route.state, isFragmentRoute) };
}
