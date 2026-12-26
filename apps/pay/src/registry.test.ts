import { createRegistryClient, getSnapshot, type RegistryClient } from '@zkpay/registry';
import { describe, expect, it } from 'vitest';
import { isClosedForNewPayments } from './registry.ts';

const BASE = 'eip155:8453';

/** Has contracts only on Base. */
function registryWith(statuses: readonly string[]): RegistryClient {
  const snapshot = getSnapshot();
  const onBase = snapshot.schemeDeployments.find(({ caip2 }) => caip2 === BASE);
  const schemeDeployments = statuses.map((status, index) => ({
    ...(onBase ?? expect.unreachable()),
    scheme: `eip155/${String(index + 1)}`,
    status,
  }));
  return createRegistryClient({ ...snapshot, schemeDeployments });
}

describe('a network is closed for new payments', () => {
  it.each([
    [false, 'it has no contract', []],
    [false, 'its contract is only planned', ['planned']],
    [false, 'its contract is open', ['active']],
    [false, 'a new contract replaced the closed one', ['issuance-closed', 'active']],
    [true, 'its contract takes no new payments', ['issuance-closed']],
    [true, 'we no longer forward from its contract either', ['recovery-only']],
  ])('%s when %s', (isClosed, _when, statuses) => {
    expect(isClosedForNewPayments(BASE, registryWith(statuses))).toBe(isClosed);
  });
});
