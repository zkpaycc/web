import { createRegistryClient, getSnapshot, type RegistryClient } from '@zkpay/registry';
import { buildActiveSnapshot } from './chain-fixtures.ts';

export function testnetsOnly(): RegistryClient {
  const snapshot = structuredClone(getSnapshot());
  const testnets = new Set(snapshot.networks.filter(({ testnet }) => testnet).map(({ caip2 }) => caip2));
  for (const deployment of snapshot.schemeDeployments) {
    if (!testnets.has(deployment.caip2)) deployment.status = 'planned';
  }
  return createRegistryClient(snapshot);
}

export function everythingOpen(): RegistryClient {
  return createRegistryClient(buildActiveSnapshot());
}
