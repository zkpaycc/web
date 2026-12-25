import type { Snapshot } from '@zkpay/registry';
import { createContext, useContext } from 'react';

export interface Config {
  readonly apiUrl: string;
  readonly payHost: string;
  readonly registry: Snapshot;
}

export const ConfigContext = createContext<Config | undefined>(undefined);

export function useConfig(): Config {
  const config = useContext(ConfigContext);
  if (config === undefined) throw new Error('useConfig needs a ConfigContext around it');
  return config;
}
