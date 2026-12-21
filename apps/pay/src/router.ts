/**
 * Dual path + fragment router for `apps/pay` (`PAY-01`, `EXP-01`, `D-72`).
 * Supports hosted path URLs (`/p/<id>`, `/P/<ID>`, `/o#<ids>`, `/o/<handle>`, `/r/<digest>`,
 * `/x`, `/x/<id>`, `/x/<id>#area=forward`, `/x/<id>#view=export`, `/x/addr/<family>/<addr>`, `/new`)
 * AND mirror fragment URLs (`/#/p/<id>`, `/#/x/<id>?area=forward&row=eip155:137`).
 */

export interface PayStateParams {
  readonly area?: 'forward';
  readonly view?: 'export' | 'receipt';
  readonly row?: string;
  readonly open: readonly string[];
  readonly mode?: 'merchant';
  readonly opt?: number;
}

export type PayRoute =
  | { readonly kind: 'home'; readonly state: PayStateParams }
  | { readonly kind: 'pay'; readonly id: string; readonly uppercased: boolean; readonly state: PayStateParams }
  | { readonly kind: 'order'; readonly ids: readonly string[]; readonly state: PayStateParams }
  | { readonly kind: 'short_order'; readonly handle: string; readonly state: PayStateParams }
  | { readonly kind: 'short_payment'; readonly digest: string; readonly state: PayStateParams }
  | { readonly kind: 'explorer_home'; readonly state: PayStateParams }
  | { readonly kind: 'explorer_record'; readonly id: string; readonly state: PayStateParams }
  | { readonly kind: 'explorer_address'; readonly family: string; readonly address: string; readonly state: PayStateParams }
  | { readonly kind: 'create'; readonly state: PayStateParams };

function parseStateParams(rawQuery: string): PayStateParams {
  const cleaned = rawQuery.replace(/^[#?]+/, '');
  if (cleaned === 'forward') {
    return { area: 'forward', open: [] };
  }
  const sp = new URLSearchParams(cleaned);
  const area = sp.get('area') === 'forward' || sp.has('forward') ? 'forward' : undefined;
  const rawView = sp.get('view');
  const view = rawView === 'export' || rawView === 'receipt' ? rawView : undefined;
  const row = sp.get('row') ?? undefined;
  const rawOpen = sp.get('open');
  const open =
    rawOpen !== null && rawOpen.length > 0
      ? rawOpen
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s.length > 0)
      : [];
  const mode = sp.get('mode') === 'merchant' ? 'merchant' : undefined;
  const rawOpt = sp.get('opt');
  const parsedOpt = rawOpt !== null ? Number.parseInt(rawOpt, 10) : Number.NaN;
  const opt = Number.isInteger(parsedOpt) && parsedOpt >= 0 ? parsedOpt : undefined;

  return {
    ...(area !== undefined ? { area } : {}),
    ...(view !== undefined ? { view } : {}),
    ...(row !== undefined ? { row } : {}),
    open,
    ...(mode !== undefined ? { mode } : {}),
    ...(opt !== undefined ? { opt } : {}),
  };
}

export function serializeStateParams(state: Partial<PayStateParams>): string {
  const sp = new URLSearchParams();
  if (state.area !== undefined) sp.set('area', state.area);
  if (state.view !== undefined) sp.set('view', state.view);
  if (state.row !== undefined) sp.set('row', state.row);
  if (state.open !== undefined && state.open.length > 0) sp.set('open', state.open.join(','));
  if (state.mode !== undefined) sp.set('mode', state.mode);
  if (state.opt !== undefined) sp.set('opt', String(state.opt));
  return sp.toString();
}

function safeDecodeUriComponent(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Lowercases ONLY strictly all-uppercase IDs (e.g. printed alphanumeric QR `/P/ZKPAY1...`).
 * Leaves mixed-case strings intact so `decodeId` enforces `SPEC.md` `T2` (`ID_TEXT_CASE`).
 */
function normalizeStrictUppercaseId(raw: string): string {
  const hasUpper = /[A-Z]/.test(raw);
  const hasLower = /[a-z]/.test(raw);
  return hasUpper && !hasLower ? raw.toLowerCase() : raw;
}

function stripTrailingSlashes(segment: string): string {
  return segment.replace(/\/+$/, '');
}

export function parsePayLocation(pathname: string, hash: string): {
  readonly route: PayRoute;
  readonly isMirrorFragment: boolean;
  readonly canonicalHref?: string;
} {
  let effectivePath = pathname;
  let stateQuery = hash.replace(/^#/, '');
  let isMirrorFragment = false;

  // Mirror fragment route: `/#/p/<id>?view=receipt`
  if (hash.startsWith('#/')) {
    isMirrorFragment = true;
    const withoutPrefix = hash.slice(1); // starts with `/`
    const qIdx = withoutPrefix.indexOf('?');
    if (qIdx >= 0) {
      effectivePath = withoutPrefix.slice(0, qIdx);
      stateQuery = withoutPrefix.slice(qIdx + 1);
    } else {
      effectivePath = withoutPrefix;
      stateQuery = '';
    }
  }

  // Order list in fragment: `/o#<id>,<id>&opt=1` or `/#/o/<id>,<id>?opt=1`
  if (effectivePath === '/o' || effectivePath === '/o/') {
    const ampIdx = stateQuery.indexOf('&');
    const idListRaw = ampIdx >= 0 ? stateQuery.slice(0, ampIdx) : stateQuery;
    const extraState = ampIdx >= 0 ? stateQuery.slice(ampIdx + 1) : '';
    const ids = idListRaw
      .split(',')
      .map((s) => normalizeStrictUppercaseId(safeDecodeUriComponent(s.trim())))
      .filter((s) => s.length > 0);
    return {
      route: { kind: 'order', ids, state: parseStateParams(extraState) },
      isMirrorFragment,
    };
  }

  if (effectivePath.startsWith('/o/')) {
    const rest = stripTrailingSlashes(effectivePath.slice(3));
    if (rest.includes(',')) {
      const ids = rest
        .split(',')
        .map((s) => normalizeStrictUppercaseId(safeDecodeUriComponent(s.trim())))
        .filter((s) => s.length > 0);
      return {
        route: { kind: 'order', ids, state: parseStateParams(stateQuery) },
        isMirrorFragment,
      };
    }
    const decodedRest = safeDecodeUriComponent(rest);
    if (/^zkpay1/i.test(decodedRest)) {
      return {
        route: {
          kind: 'order',
          ids: [normalizeStrictUppercaseId(decodedRest)],
          state: parseStateParams(stateQuery),
        },
        isMirrorFragment,
      };
    }
    return {
      route: { kind: 'short_order', handle: decodedRest, state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  if (effectivePath.startsWith('/r/')) {
    const digest = safeDecodeUriComponent(stripTrailingSlashes(effectivePath.slice(3))).toLowerCase();
    return {
      route: { kind: 'short_payment', digest, state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  // Uppercase printed QR route `/P/<ID>` -> lowercased to `/p/<id>` only when strictly all-uppercase (`PAY-01`, `T2`)
  if (effectivePath.startsWith('/P/')) {
    const rawId = safeDecodeUriComponent(stripTrailingSlashes(effectivePath.slice(3)));
    const id = normalizeStrictUppercaseId(rawId);
    const state = parseStateParams(stateQuery);
    const qs = serializeStateParams(state);
    return {
      route: { kind: 'pay', id, uppercased: id !== rawId, state },
      isMirrorFragment,
      ...(id !== rawId
        ? {
            canonicalHref: isMirrorFragment
              ? `/#/p/${id}${qs.length > 0 ? `?${qs}` : ''}`
              : `/p/${id}${qs.length > 0 ? `#${qs}` : ''}`,
          }
        : {}),
    };
  }

  if (effectivePath.startsWith('/p/')) {
    const id = safeDecodeUriComponent(stripTrailingSlashes(effectivePath.slice(3)));
    return {
      route: { kind: 'pay', id, uppercased: false, state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  if (effectivePath === '/new' || effectivePath === '/create') {
    return {
      route: { kind: 'create', state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  if (effectivePath === '/x' || effectivePath === '/x/' || effectivePath === '/X' || effectivePath === '/X/') {
    return {
      route: { kind: 'explorer_home', state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  if (effectivePath.startsWith('/x/addr/')) {
    const parts = stripTrailingSlashes(effectivePath.slice('/x/addr/'.length)).split('/');
    const family = safeDecodeUriComponent(parts[0] ?? '');
    const address = safeDecodeUriComponent(parts.slice(1).join('/'));
    return {
      route: { kind: 'explorer_address', family, address, state: parseStateParams(stateQuery) },
      isMirrorFragment,
    };
  }

  if (effectivePath.startsWith('/X/')) {
    const rawId = safeDecodeUriComponent(stripTrailingSlashes(effectivePath.slice(3)));
    const id = normalizeStrictUppercaseId(rawId);
    const state = parseStateParams(stateQuery);
    const qs = serializeStateParams(state);
    return {
      route: { kind: 'explorer_record', id, state },
      isMirrorFragment,
      ...(id !== rawId || stateQuery === 'forward'
        ? {
            canonicalHref: isMirrorFragment
              ? `/#/x/${id}${qs.length > 0 ? `?${qs}` : ''}`
              : `/x/${id}${qs.length > 0 ? `#${qs}` : ''}`,
          }
        : {}),
    };
  }

  if (effectivePath.startsWith('/x/')) {
    const id = safeDecodeUriComponent(stripTrailingSlashes(effectivePath.slice(3)));
    const state = parseStateParams(stateQuery);
    const needsForwardCanonical = stateQuery === 'forward';
    const qs = serializeStateParams(state);
    return {
      route: { kind: 'explorer_record', id, state },
      isMirrorFragment,
      ...(needsForwardCanonical
        ? {
            canonicalHref: isMirrorFragment
              ? `/#/x/${id}?${qs}`
              : `/x/${id}#${qs}`,
          }
        : {}),
    };
  }

  return {
    route: { kind: 'home', state: parseStateParams(stateQuery) },
    isMirrorFragment,
  };
}

export function formatPayHref(
  path: string,
  state: Partial<PayStateParams> | undefined,
  isMirrorFragment: boolean,
): string {
  const qs = state !== undefined ? serializeStateParams(state) : '';
  if (isMirrorFragment) {
    return `/#${path}${qs.length > 0 ? `?${qs}` : ''}`;
  }
  return `${path}${qs.length > 0 ? `#${qs}` : ''}`;
}
