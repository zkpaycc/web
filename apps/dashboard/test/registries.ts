import { getSnapshot, type Snapshot } from '@zkpay/registry';

export function registryWithOpen(...networks: readonly string[]): Snapshot {
  return registryWith(Object.fromEntries(networks.map((network) => [network, 'active'])));
}

export function registryWith(statuses: Readonly<Record<string, string>>): Snapshot {
  const snapshot = getSnapshot();
  return {
    ...snapshot,
    schemeDeployments: snapshot.schemeDeployments.map((deployment) => ({
      ...deployment,
      status: statuses[deployment.caip2] ?? 'planned',
    })),
  };
}
