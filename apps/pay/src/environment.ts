import { createContext, useContext } from 'react';
import type { PipelineOptions } from './pipeline.ts';
import type { PayStateParams } from './router.ts';

export interface PayEnvironment {
  readonly apiBaseUrl: string | null;
  readonly realtimeBaseUrl: string | null;
  readonly fetchFn: typeof fetch;
  readonly isPopup: boolean;
  readonly options: PipelineOptions;
  readonly href: (path: string, state?: Partial<PayStateParams>) => string;
  /** The page then goes on without the sources at `refusedHosts`. */
  readonly changeSource: (caip2: string, refusedHosts?: readonly string[]) => void;
}

export const PayEnvironmentContext = createContext<PayEnvironment | null>(null);

export function usePayEnvironment(): PayEnvironment {
  const environment = useContext(PayEnvironmentContext);
  if (environment === null) throw new Error('This component needs a <PayEnvironmentContext> around it');
  return environment;
}

export function useCheckoutLink(id: string, state?: Partial<PayStateParams>): string {
  const { href } = usePayEnvironment();
  return new URL(href(`/p/${id}`, state), window.location.href).href;
}
