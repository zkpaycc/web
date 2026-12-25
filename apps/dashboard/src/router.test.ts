// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { hrefOf, parseLocation, useLocation, useNavigate, type RouteName } from './router.ts';

const PAGES: readonly (readonly [string, RouteName, string])[] = [
  ['/', 'home', ''],
  ['/signin', 'signIn', ''],
  ['/onboarding', 'onboarding', ''],
  ['/payments', 'payments', ''],
  ['/payments/zkpay1abc', 'payment', 'zkpay1abc'],
  ['/forwards', 'forwards', ''],
  ['/exceptions', 'exceptions', ''],
  ['/links', 'links', ''],
  ['/links/new', 'newLink', ''],
  ['/webhooks', 'webhooks', ''],
  ['/webhooks/a-uuid', 'webhook', 'a-uuid'],
  ['/developers/keys', 'apiKeys', ''],
  ['/settings/destinations', 'destinations', ''],
  ['/settings/destinations/history', 'destinationHistory', ''],
  ['/settings/team', 'team', ''],
  ['/settings/team/accept', 'acceptInvite', ''],
  ['/settings/payments', 'paymentSettings', ''],
  ['/settings/recovery-kit', 'recoveryKit', ''],
];

describe('parseLocation', () => {
  it.each(PAGES)('finds the page of %s, live and in test mode', (path, name, id) => {
    expect(parseLocation(path, '')).toMatchObject({ name, id, testMode: false });
    expect(parseLocation(`/test${path}`, '')).toMatchObject({ name, id, testMode: true });
  });

  it('reads the query, and does not mind a slash at the end', () => {
    const { name, query } = parseLocation('/payments/', '?status=paid&q=a+b');

    expect(name).toBe('payments');
    expect(Object.fromEntries(query)).toEqual({ status: 'paid', q: 'a b' });
  });

  it.each(['/nothing', '/payments/a/b', '/payments/%', '/testing', '/test/nothing'])(
    'has no page for %s',
    (path) => {
      expect(parseLocation(path, '').name).toBe('notFound');
    },
  );
});

describe('hrefOf', () => {
  it.each(PAGES)('leads back to %s', (path, to, id) => {
    expect(hrefOf({ to, id }, false)).toBe(path);
    expect(parseLocation(hrefOf({ to, id }, true), '')).toMatchObject({ name: to, id });
  });

  it('escapes the id and leaves out empty filters', () => {
    const target: Parameters<typeof hrefOf>[0] = {
      to: 'payment',
      id: 'a/b%',
      query: { q: 'x&y', status: '', kind: undefined },
    };

    expect(hrefOf(target, true)).toBe('/test/payments/a%2Fb%25?q=x%26y');
  });
});

describe('useLocation', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/test/payments');
  });

  it('follows what the app opens and the Back button', async () => {
    const { result } = renderHook(() => ({ location: useLocation(), navigate: useNavigate() }));

    act(() => {
      result.current.navigate({ to: 'payment', id: 'zkpay1abc' });
    });
    expect(result.current.location).toMatchObject({ name: 'payment', id: 'zkpay1abc', testMode: true });
    expect(window.location.pathname).toBe('/test/payments/zkpay1abc');

    await act(async () => {
      const wentBack = new Promise((resolve) => {
        window.addEventListener('popstate', resolve, { once: true });
      });
      window.history.back();
      await wentBack;
    });
    expect(result.current.location.name).toBe('payments');
  });

  it('can take the place of the page that is open', () => {
    const { result } = renderHook(() => useNavigate());
    const pages = window.history.length;

    act(() => {
      result.current({ to: 'home' }, { replace: true });
    });

    expect(window.location.pathname).toBe('/test');
    expect(window.history.length).toBe(pages);
  });
});
