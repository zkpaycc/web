import { isDeepStrictEqual } from 'node:util';
import { decodeId } from '@zkpay/core';
import { mintId, type MintParams } from '@zkpay/sdk/mint';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createChannel, createOneTimePayment } from './payments.ts';

const PAYMENT = {
  network: 'eip155:84532',
  destination: '0x1111111111111111111111111111111111111111',
  reference: 'order-1a2b3c4d',
};
const CHECKOUT = {
  amount: '25.00',
  returnUrl: 'https://zkpay.cc/demo?order=order-1a2b3c4d',
  cancelUrl: 'https://zkpay.cc/demo?cancelled=order-1a2b3c4d',
  returnsWhenSeen: true,
};

async function asksFor(id: string, terms: MintParams): Promise<boolean> {
  const expected = await mintId(terms, { destination: PAYMENT.destination });
  const withoutNonce = (text: string) => ({ ...decodeId(text).fields, nonce: null });
  return isDeepStrictEqual(withoutNonce(id), withoutNonce(expected.id));
}

function answerWith(response: Response) {
  const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchFn);
  return () => {
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    return { url, body: JSON.parse(init?.body as string) as Record<string, unknown> };
  };
}

describe('creating a demo payment', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('registers 25 USDC that go to the wallet of the shop', async () => {
    const sent = answerWith(new Response('{}', { status: 201 }));

    const id = await createOneTimePayment('https://api.zkpay.cc', PAYMENT, CHECKOUT);

    expect(sent()).toMatchObject({
      url: 'https://api.zkpay.cc/v2/payments',
      body: { id, kind: 'single', return_on: 'detected', reference_id: PAYMENT.reference },
    });
    expect(await asksFor(id, { network: PAYMENT.network, asset: 'USDC', amount: '25000000' })).toBe(true);
  });

  it('registers an address without an amount for a customer', async () => {
    const sent = answerWith(new Response('{}', { status: 201 }));

    const id = await createChannel('https://api.zkpay.cc', { ...PAYMENT, reference: 'customer:alice' });

    expect(sent().body).toMatchObject({ id, kind: 'per_customer', reference_id: 'customer:alice' });
    expect(await asksFor(id, { network: PAYMENT.network, asset: 'USDC' })).toBe(true);
  });

  it.each([
    ['what the API says', () => Promise.resolve(Response.json({ error: { message: 'Slow down' } }, { status: 429 })), 'Slow down'],
    ['the status when the answer is no JSON', () => Promise.resolve(new Response('<html>', { status: 502 })), /status 502/],
    ['that zkpay is out of reach', () => Promise.reject(new TypeError('Failed to fetch')), /cannot be reached/],
  ])('fails with %s', async (_, respond, message) => {
    vi.stubGlobal('fetch', respond);

    await expect(createOneTimePayment('https://api.zkpay.cc', PAYMENT, CHECKOUT)).rejects.toThrow(message);
  });
});
