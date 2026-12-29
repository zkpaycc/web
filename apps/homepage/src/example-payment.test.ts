import { decodeId } from '@zkpay/core';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { eip155Adapter } from '@zkpay/sdk/evm';
import { anchorFromRegistry, mintId, resolveNetwork } from '@zkpay/sdk/mint';
import { describe, expect, it } from 'vitest';
import { EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from './example-payment.ts';
import { listNetworkFacts } from './networks.ts';

function termsOf(id: string): unknown {
  return { ...decodeId(id).fields, nonce: null };
}

describe('the example payment', () => {
  it('asks for what the example request asks for', async () => {
    const { destination, ...terms } = EXAMPLE_REQUEST;
    const { id } = await mintId(terms, { destination });

    expect(termsOf(EXAMPLE_PAYMENT.id)).toEqual(termsOf(id));
  });

  it('has the address that the contract derives for it', async () => {
    const id = decodeId(EXAMPLE_PAYMENT.id);
    const { caip2 } = resolveNetwork(createRegistryClient(getSnapshot()), EXAMPLE_REQUEST.network);
    const anchor = anchorFromRegistry(getSnapshot(), 'eip155', id.fields.scheme, caip2);

    expect(await eip155Adapter.deriveDeposit(id, anchor)).toMatchObject({ address: EXAMPLE_PAYMENT.address });
  });

  it('is on a network that is open, and names it', () => {
    const { name } = resolveNetwork(createRegistryClient(getSnapshot()), EXAMPLE_REQUEST.network);

    expect(EXAMPLE_PAYMENT.networkName).toBe(name);
    expect(listNetworkFacts().find((network) => network.name === name)).toMatchObject({ isOpen: true, isTestnet: true });
  });
});
