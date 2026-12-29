import { execFileSync } from 'node:child_process';
import { decodeId } from '@zkpay/core';
import { createRegistryClient, getSnapshot } from '@zkpay/registry';
import { eip155Adapter } from '@zkpay/sdk/evm';
import { anchorFromRegistry, mintId, resolveNetwork } from '@zkpay/sdk/mint';
import { describe, expect, it } from 'vitest';
import { CREATE_COMMAND, EXAMPLE_PAYMENT, EXAMPLE_REQUEST } from './example-payment.ts';
import { listNetworkFacts } from './networks.ts';

function termsOf(id: string): unknown {
  return { ...decodeId(id).fields, nonce: null };
}

describe('the command on the front page', () => {
  it('sends the request in one piece from a shell', () => {
    const script = `curl() { for argument in "$@"; do printf '%s\\0' "$argument"; done; }\n${CREATE_COMMAND}`;
    const [url, , header, , body = ''] = execFileSync('sh', ['-c', script], { encoding: 'utf8' }).split('\0');

    expect(url).toBe('https://api.zkpay.cc/v2/payments');
    expect(header).toBe('Content-Type: application/json');
    expect(JSON.parse(body)).toEqual(EXAMPLE_REQUEST);
  });
});

describe('the example payment', () => {
  it('asks for what the command asks for', async () => {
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
