import { getSnapshot, type Snapshot } from '@zkpay/registry';

/** The registry on the day when these networks are open and no other is. */
export function registryWithOpen(...networks: readonly string[]): Snapshot {
  const snapshot = getSnapshot();
  return {
    ...snapshot,
    schemeDeployments: snapshot.schemeDeployments.map((deployment) => ({
      ...deployment,
      status: networks.includes(deployment.caip2) ? 'active' : 'planned',
    })),
  };
}
