import { getSnapshot, type Snapshot } from '@zkpay/registry';

/** The registry on the day when these networks are open and no other is. */
export function registryWithOpen(...networks: readonly string[]): Snapshot {
  return registryWith(Object.fromEntries(networks.map((network) => [network, 'active'])));
}

/** The registry with these statuses. The contracts on every other network are planned. */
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
