import { getSnapshot, type Snapshot } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { listNetworkFacts } from './networks.ts';

function openNames(snapshot: Snapshot): string[] {
  return listNetworkFacts(snapshot)
    .filter(({ isOpen }) => isOpen)
    .map(({ name }) => name);
}

describe('listNetworkFacts', () => {
  it('has every network of the registry once, by name', () => {
    const names = listNetworkFacts().map(({ name }) => name);

    expect(names).toHaveLength(getSnapshot().networks.length);
    expect(names.slice(0, 3)).toEqual(['Base', 'Base Sepolia', 'BNB Smart Chain']);
  });

  it('puts the dollar coins first, each with the least our bot forwards', () => {
    expect(listNetworkFacts().find(({ name }) => name === 'Ethereum')?.coins).toEqual([
      { symbol: 'USDC', decimals: 6, minimum: 10_000_000n },
      { symbol: 'USDT', decimals: 6, minimum: 10_000_000n },
      { symbol: 'ETH', decimals: 18, minimum: 5_000_000_000_000_000n },
    ]);
  });

  it('counts a network as open only while its contract is active', () => {
    const snapshot = getSnapshot();
    const statuses = new Map([
      ['eip155:8453', 'active'],
      ['eip155:1', 'issuance-closed'],
    ]);
    const onlyBase: Snapshot = {
      ...snapshot,
      schemeDeployments: snapshot.schemeDeployments.map((deployment) => ({
        ...deployment,
        status: statuses.get(deployment.caip2) ?? 'planned',
      })),
    };

    expect(openNames(onlyBase)).toEqual(['Base']);
  });
});
