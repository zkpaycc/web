import { createRegistryClient, getSnapshot, type RegistryClient } from '@zkpay/registry';
import { buildActiveSnapshot } from './chain-fixtures.ts';

export function testnetsOnly(): RegistryClient {
  const snapshot = getSnapshot();
  const testnets = new Set(snapshot.networks.filter(({ testnet }) => testnet).map(({ caip2 }) => caip2));
  const schemeDeployments = snapshot.schemeDeployments.map((deployment) =>
    testnets.has(deployment.caip2) ? deployment : { ...deployment, status: 'planned' },
  );
  return createRegistryClient({ ...snapshot, schemeDeployments });
}

export function withStatus(network: string, status: string): RegistryClient {
  const snapshot = getSnapshot();
  const schemeDeployments = snapshot.schemeDeployments.map((deployment) =>
    deployment.caip2 === network ? { ...deployment, status } : deployment,
  );
  return createRegistryClient({ ...snapshot, schemeDeployments });
}

export function everythingOpen(): RegistryClient {
  return createRegistryClient(buildActiveSnapshot());
}
