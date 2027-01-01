import { decodeId } from '@zkpay/core';
import { API_ERROR_CODES } from '@zkpay/sdk';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { paymentAnswer, type NewPaymentBody } from '../../test/demo-api.ts';
import { createChannel, createOneTimePayment, type Receiver } from './payments.ts';
import { findEndpoints, listDemoNetworks } from './settings.ts';

const ENDPOINTS = findEndpoints({ hostname: 'zkpay.cc', search: '' });
const ADDRESS = '0x2222222222222222222222222222222222222222';
const CHECKOUT = {
  amount: '12.00',
  returnUrl: 'https://zkpay.cc/demo?order=order-1a2b3c4d',
  cancelUrl: 'https://zkpay.cc/demo?cancelled=order-1a2b3c4d',
  returnsWhenSeen: true,
};

function receiverOn(name: string): Receiver {
  const network = listDemoNetworks().find((candidate) => candidate.name === name);
  if (network === undefined) throw new Error(`The demo does not offer ${name}`);
  return { network, address: ADDRESS };
}

function termsOf(id: string) {
  const { fields, terms } = decodeId(id);
  return { destination: `0x${Buffer.from(fields.destination).toString('hex')}`, amount: terms.amount };
}

describe('creating a demo payment', () => {
  const receiver = receiverOn('Base Sepolia');
  const requests: { url: string; body: NewPaymentBody }[] = [];

  function acceptPayments(): void {
    requests.length = 0;
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string) as NewPaymentBody;
      requests.push({ url, body });
      return Promise.resolve(Response.json(paymentAnswer(body), { status: 201 }));
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('asks for 12 USDC that go to the wallet of the shop', async () => {
    acceptPayments();

    const id = await createOneTimePayment(receiver, ENDPOINTS, CHECKOUT);

    expect(requests).toMatchObject([
      {
        url: 'https://api.zkpay.cc/v2/payments',
        body: { id, redirect_url: CHECKOUT.returnUrl, cancel_url: CHECKOUT.cancelUrl, auto_redirect_seconds: 5 },
      },
    ]);
    expect(termsOf(id)).toEqual({ destination: ADDRESS, amount: 12_000_000n });
  });

  it.each([
    [true, 'detected'],
    [false, 'confirmed'],
  ])('with Fast Return %s, lets the customer go back once the money is %s', async (returnsWhenSeen, returnOn) => {
    acceptPayments();

    await createOneTimePayment(receiver, ENDPOINTS, { ...CHECKOUT, returnsWhenSeen });

    expect(requests[0]?.body.return_on).toBe(returnOn);
  });

  it('creates an address that takes any amount for a customer', async () => {
    acceptPayments();

    const id = await createChannel(receiver, ENDPOINTS);

    expect(termsOf(id)).toEqual({ destination: ADDRESS, amount: undefined });
  });

  it.each([
    [
      'what the API says',
      () => Response.json({ error: { code: API_ERROR_CODES.networkNotActive, message: 'Not open' } }, { status: 422 }),
      'Not open',
    ],
    ['that zkpay is out of reach', () => new Response('<html>', { status: 400 }), /cannot be reached/],
    [
      'the same when the API is busy',
      () =>
        Response.json(
          { error: { code: API_ERROR_CODES.rateLimited, message: 'Too many requests' } },
          { status: 429, headers: { 'retry-after': '0' } },
        ),
      /cannot be reached/,
    ],
  ])('fails with %s', async (_, answer, message) => {
    vi.stubGlobal('fetch', () => Promise.resolve(answer()));

    await expect(createOneTimePayment(receiver, ENDPOINTS, CHECKOUT)).rejects.toThrow(message);
  });
});
