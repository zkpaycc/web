/**
 * URL-first router for `apps/dashboard` (`DASH-01`..`DASH-13`).
 * Every screen supports the `/test` prefix for strict Test Mode (`livemode: false`, `D-175`).
 */

export type DashboardScreen =
  | { readonly kind: 'signin' }
  | { readonly kind: 'onboarding' }
  | { readonly kind: 'home' }
  | { readonly kind: 'payments'; readonly searchParams: URLSearchParams }
  | { readonly kind: 'payment_detail'; readonly paymentId: string }
  | { readonly kind: 'forwards'; readonly searchParams: URLSearchParams }
  | { readonly kind: 'exceptions'; readonly searchParams: URLSearchParams }
  | { readonly kind: 'links'; readonly searchParams: URLSearchParams }
  | { readonly kind: 'links_new'; readonly searchParams: URLSearchParams }
  | { readonly kind: 'webhooks'; readonly endpointId?: string }
  | { readonly kind: 'api_keys' }
  | { readonly kind: 'destinations' }
  | { readonly kind: 'destinations_history' }
  | { readonly kind: 'team' }
  | { readonly kind: 'settings_payments' }
  | { readonly kind: 'recovery_kit' };

export interface ParsedDashboardRoute {
  readonly testMode: boolean;
  readonly screen: DashboardScreen;
}

export function parseDashboardLocation(pathname: string, search: string): ParsedDashboardRoute {
  const sp = new URLSearchParams(search);
  let testMode = false;
  let path = pathname || '/';

  if (path === '/test' || path.startsWith('/test/')) {
    testMode = true;
    path = path.slice('/test'.length) || '/';
  }

  if (path === '/signin') return { testMode, screen: { kind: 'signin' } };
  if (path === '/onboarding') return { testMode, screen: { kind: 'onboarding' } };
  if (path === '/payments') return { testMode, screen: { kind: 'payments', searchParams: sp } };
  if (path.startsWith('/payments/')) {
    return {
      testMode,
      screen: { kind: 'payment_detail', paymentId: decodeURIComponent(path.slice('/payments/'.length)) },
    };
  }
  if (path === '/forwards') return { testMode, screen: { kind: 'forwards', searchParams: sp } };
  if (path === '/exceptions') return { testMode, screen: { kind: 'exceptions', searchParams: sp } };
  if (path === '/links') return { testMode, screen: { kind: 'links', searchParams: sp } };
  if (path === '/links/new') return { testMode, screen: { kind: 'links_new', searchParams: sp } };
  if (path === '/webhooks') return { testMode, screen: { kind: 'webhooks' } };
  if (path.startsWith('/webhooks/')) {
    return {
      testMode,
      screen: {
        kind: 'webhooks',
        endpointId: decodeURIComponent(path.slice('/webhooks/'.length)),
      },
    };
  }
  if (path === '/developers/keys') return { testMode, screen: { kind: 'api_keys' } };
  if (path === '/settings/destinations') return { testMode, screen: { kind: 'destinations' } };
  if (path === '/settings/destinations/history') {
    return { testMode, screen: { kind: 'destinations_history' } };
  }
  if (path === '/settings/team') return { testMode, screen: { kind: 'team' } };
  if (path === '/settings/payments') return { testMode, screen: { kind: 'settings_payments' } };
  if (path === '/settings/recovery-kit') return { testMode, screen: { kind: 'recovery_kit' } };

  return { testMode, screen: { kind: 'home' } };
}

export function dashboardHref(path: string, testMode: boolean): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  if (!testMode) return normalized;
  return normalized === '/' ? '/test' : `/test${normalized}`;
}
