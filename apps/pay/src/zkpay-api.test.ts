import { mintId, type MintedId } from '@zkpay/sdk/mint';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { buildActiveSnapshot } from '../test/chain-fixtures.ts';
import { paymentAnswer } from '../test/payment-answer.ts';
import { readPayment, registerPayment } from './zkpay-api.ts';

const API = 'https://api.example.test/';

let minted: MintedId;

beforeAll(async () => {
  minted = await mintId(
    { network: 'base', asset: 'USDC', amount: 25_000_000n },
    { destination: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', snapshot: buildActiveSnapshot() },
  );
});

const answering = (response: Response | Error) =>
  vi.fn<typeof fetch>(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));

describe('readPayment', () => {
  it('reads a payment with the mark of its version', async () => {
    const payment = paymentAnswer(minted);
    const fetchFn = answering(Response.json(payment, { headers: { etag: '"7"' } }));

    expect(await readPayment(API, minted.id, { fetchFn })).toEqual({ kind: 'payment', payment, etag: '"7"' });
    expect(fetchFn).toHaveBeenCalledExactlyOnceWith(`https://api.example.test/v2/payments/${minted.id}`, {
      headers: { accept: 'application/json' },
    });
  });

  it('asks only for what is newer than the last answer', async () => {
    const fetchFn = answering(new Response(null, { status: 304 }));

    expect(await readPayment(API, minted.id, { fetchFn, etag: '"7"' })).toEqual({ kind: 'unchanged' });
    expect(fetchFn.mock.calls[0]?.[1]?.headers).toMatchObject({ 'if-none-match': '"7"' });
  });

  it('knows a payment that nobody registered', async () => {
    const fetchFn = answering(Response.json({ error: { code: 'not_found' } }, { status: 404 }));

    expect(await readPayment(API, minted.id, { fetchFn })).toEqual({ kind: 'not_registered' });
  });

  it.each([
    ['a server in trouble', () => new Response('Bad gateway', { status: 502 })],
    ['something that is not JSON', () => new Response('<html>')],
    ['no answer', () => new TypeError('Failed to fetch')],
    ['a payment without amounts', () => Response.json({ ...paymentAnswer(minted), received: undefined })],
    ['amounts that are not whole numbers', () => Response.json(paymentAnswer(minted, { received: { confirmed: '1.5', pending: '0' } }))],
    ['transfers that are not a list', () => Response.json({ ...paymentAnswer(minted), transfers: null })],
  ])('fails on %s', async (_what, response) => {
    expect(await readPayment(API, minted.id, { fetchFn: answering(response()) })).toEqual({ kind: 'failed' });
  });
});

describe('registerPayment', () => {
  const register = (fetchFn: typeof fetch) =>
    registerPayment(API, { id: minted.id, deposit_address: minted.deposit.address }, fetchFn);

  it('tells zkpay the id and the address that belongs to it', async () => {
    const fetchFn = answering(Response.json(paymentAnswer(minted), { status: 201 }));

    expect(await register(fetchFn)).toEqual({ kind: 'registered' });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.test/v2/payments');
    expect(init).toMatchObject({ method: 'POST', headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(init?.body as string)).toEqual({ id: minted.id, deposit_address: minted.deposit.address });
  });

  it('passes on why zkpay refused it', async () => {
    const error = { code: 'network_not_active', message: 'Network "eip155:84532" is not enabled on this server.' };

    expect(await register(answering(Response.json({ error }, { status: 422 })))).toEqual({
      kind: 'refused',
      reason: error.message,
    });
  });

  it.each([
    ['no answer', () => new TypeError('Failed to fetch')],
    ['an error page', () => new Response('<html>', { status: 502 })],
    ['a refusal without a reason', () => Response.json({}, { status: 500 })],
  ])('fails on %s', async (_what, response) => {
    expect(await register(answering(response()))).toEqual({ kind: 'failed' });
  });

  it('gives up on a server that never answers', async () => {
    const deadline = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(deadline.signal);
    const silent = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Timed out', 'TimeoutError'));
          });
        }),
    );

    const answer = register(silent);
    deadline.abort();

    expect(await answer).toEqual({ kind: 'failed' });
    expect(timeout).toHaveBeenCalledWith(10_000);
    timeout.mockRestore();
  });
});
