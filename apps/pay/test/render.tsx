import { cleanup, render, type RenderResult } from '@testing-library/react';
import type { MintedId } from '@zkpay/sdk/mint';
import type { ReactNode } from 'react';
import { afterEach } from 'vitest';
import { PayApp, type PayAppProps } from '../src/App.tsx';
import { PayEnvironmentContext, type PayEnvironment } from '../src/environment.ts';
import { ENGLISH, LanguageProvider } from '../src/language.tsx';
import { formatPayHref } from '../src/router.ts';
import { everythingOpen } from './registries.ts';

window.scrollTo = () => undefined;

afterEach(() => {
  cleanup();
  localStorage.clear();
});

export function openPage(href: string, { options, ...props }: PayAppProps = {}): RenderResult {
  window.history.replaceState(null, '', href);
  return render(<PayApp {...props} options={{ registry: everythingOpen(), ...options }} />);
}

export function openCheckout(
  { id }: Pick<MintedId, 'id'>,
  reader: unknown,
  { options, ...props }: PayAppProps = {},
): RenderResult {
  return openPage(`/p/${id}`, { ...props, options: { openReader: () => reader, ...options } });
}

export function renderScreen(screen: ReactNode, environment: Partial<PayEnvironment> = {}): RenderResult {
  const complete: PayEnvironment = {
    apiBaseUrl: null,
    realtimeBaseUrl: null,
    fetchFn: () => Promise.reject(new TypeError('Failed to fetch')),
    options: {},
    isPopup: false,
    href: (path, state) => formatPayHref(path, state, false),
    changeSource: () => undefined,
    ...environment,
  };
  return render(
    <LanguageProvider initial={ENGLISH} navigate={() => undefined}>
      <PayEnvironmentContext value={complete}>{screen}</PayEnvironmentContext>
    </LanguageProvider>,
  );
}
