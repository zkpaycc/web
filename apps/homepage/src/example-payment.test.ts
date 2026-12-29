import { decodeId } from '@zkpay/core';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { mintId, resolveNetwork } from '@zkpay/sdk/mint';
import { describe, expect, it } from 'vitest';
import { CHECKOUT_URL, EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from './example-payment.ts';
import { listNetworkFacts } from './networks.ts';

function termsOf(id: string): unknown {
  return { ...decodeId(id).fields, nonce: null };
}

describe('the example payment', () => {
  it('opens at the address where the checkout shows a payment', () => {
    expect(CHECKOUT_URL).toBe(`https://pay.zkpay.cc/p/${EXAMPLE_PAYMENT.id}`);
  });

  it('asks for what the example request asks for', async () => {
    const { destination, ...terms } = EXAMPLE_REQUEST;
    const { id } = await mintId(terms, { destination });

    expect(termsOf(EXAMPLE_PAYMENT.id)).toEqual(termsOf(id));
  });

  it('is on a network that is open, and names it', () => {
    const { name } = resolveNetwork(createRegistryClient(getSnapshot()), EXAMPLE_REQUEST.network);

    expect(EXAMPLE_PAYMENT.networkName).toBe(name);
    expect(listNetworkFacts().find((network) => network.name === name)).toMatchObject({ isOpen: true, isTestnet: true });
  });
});
