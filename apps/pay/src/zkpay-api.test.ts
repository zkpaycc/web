import type { MintedId } from '@zkpay/sdk/mint';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { paymentAnswer, settlementAnswer, transferAnswer } from '../test/payment-answer.ts';
import { mint } from '../test/payments.ts';
import { isPayment, readPayment, registerPayment, type PaymentAnswer, type RegisterAnswer } from './zkpay-api.ts';

const fetchFn = vi.fn<typeof fetch>();
const API = { apiBaseUrl: 'https://api.example.test/', fetchFn };

const answerWith = (response: Response | Error): void => {
  fetchFn.mockImplementation(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)));
};

let minted: MintedId;

beforeAll(async () => {
  minted = await mint();
});

beforeEach(() => {
  fetchFn.mockReset();
});

const read = (left = new AbortController().signal): Promise<PaymentAnswer> => readPayment(API, minted.id, left);
const register = (): Promise<RegisterAnswer> =>
  registerPayment(API, { id: minted.id, deposit_address: minted.deposit.address });

describe('isPayment', () => {
  const complete = () =>
    paymentAnswer(minted, { transfers: [transferAnswer('25000000')], settlements: [settlementAnswer()] });

  it('knows a payment with everything that this page reads', () => {
    expect(isPayment(complete())).toBe(true);
    expect(isPayment({ ...complete(), something_new: 1 })).toBe(true);
  });

  it.each([
    'sequence',
    'digest',
    'deposit_address',
    'kind',
    'status',
    'amount_status',
    'settlement_status',
    'tolerance_bps',
    'received',
    'destination_retired_at',
    'redirect_url',
    'transfers',
    'settlements',
  ])('knows no payment without "%s"', (name) => {
    expect(isPayment({ ...complete(), [name]: undefined })).toBe(false);
  });

  it.each(['network', 'tx_hash', 'asset', 'amount', 'from', 'status', 'match', 'block_time'])(
    'knows no payment whose transfer has no "%s"',
    (name) => {
      const transfer = { ...transferAnswer('1'), [name]: undefined };
      expect(isPayment({ ...complete(), transfers: [transferAnswer('1'), transfer] })).toBe(false);
    },
  );

  it.each(['network', 'tx_hash', 'asset', 'merchant_amount', 'fee_amount', 'kind', 'block_time'])(
    'knows no payment whose forward has no "%s"',
    (name) => {
      const settlement = { ...settlementAnswer(), [name]: undefined };
      expect(isPayment({ ...complete(), settlements: [settlement] })).toBe(false);
    },
  );

  it.each([
    ['an amount with a decimal point', { received: { confirmed: '1.5', pending: '0' } }],
    ['a negative amount', { received: { confirmed: '0', pending: '-1' } }],
    ['a sequence that is not a whole number', { sequence: 1.5 }],
    ['a time that is none', { destination_retired_at: 'yesterday' }],
    ['transfers that are not a list', { transfers: {} }],
  ])('knows no payment with %s', (_what, changes) => {
    expect(isPayment({ ...complete(), ...changes })).toBe(false);
  });

  it.each([[null], ['payment'], [[]]])('takes %j for no payment', (body) => {
    expect(isPayment(body)).toBe(false);
  });
});

describe('readPayment', () => {
  it('reads a payment by its id', async () => {
    const payment = paymentAnswer(minted);
    answerWith(Response.json(payment));

    expect(await read()).toEqual({ kind: 'payment', payment });
    expect(fetchFn.mock.calls[0]?.[0]).toBe(`https://api.example.test/v2/payments/${minted.id}`);
  });

  it('knows a payment that nobody registered', async () => {
    answerWith(Response.json({ error: { code: 'not_found' } }, { status: 404 }));

    expect(await read()).toEqual({ kind: 'not_registered' });
  });

  it.each([
    ['a server in trouble', () => new Response('Bad gateway', { status: 502 })],
    ['something that is not JSON', () => new Response('<html>')],
    ['no answer', () => new TypeError('Failed to fetch')],
    ['something that is no payment', () => Response.json({ status: 'paid' })],
  ])('fails on %s', async (_what, response) => {
    answerWith(response());

    expect(await read()).toEqual({ kind: 'failed' });
  });

  it.each([
    ['in seconds', '120', 120_000],
    ['as a date', new Date(Date.UTC(2026, 11, 25, 12, 2)).toUTCString(), 120_000],
    ['in the past', new Date(Date.UTC(2026, 11, 25, 11)).toUTCString(), 0],
    ['for longer than an hour', '86400', 3_600_000],
    ['in words', 'later', undefined],
  ])('knows how long zkpay wants to be left alone, given %s', async (_form, header, retryAfterMs) => {
    vi.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 25, 12));
    answerWith(new Response(null, { status: 429, headers: { 'retry-after': header } }));

    expect(await read()).toEqual({ kind: 'failed', retryAfterMs });
    vi.restoreAllMocks();
  });
});

describe('registerPayment', () => {
  it('tells zkpay the id and the address that belongs to it', async () => {
    answerWith(Response.json(paymentAnswer(minted), { status: 201 }));

    expect(await register()).toEqual({ kind: 'registered' });
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.test/v2/payments');
    expect(init).toMatchObject({ method: 'POST', headers: { 'content-type': 'application/json' } });
    expect(JSON.parse(init?.body as string)).toEqual({ id: minted.id, deposit_address: minted.deposit.address });
  });

  it('passes on why zkpay refused it', async () => {
    const error = { code: 'network_not_active', message: 'Network "eip155:84532" is not enabled on this server.' };
    answerWith(Response.json({ error }, { status: 422 }));

    expect(await register()).toEqual({ kind: 'refused', reason: error.message });
  });

  it.each([
    ['no answer', () => new TypeError('Failed to fetch')],
    ['an error page', () => new Response('<html>', { status: 502 })],
    ['a refusal without a reason', () => Response.json({}, { status: 500 })],
  ])('fails on %s', async (_what, response) => {
    answerWith(response());

    expect(await register()).toEqual({ kind: 'failed' });
  });
});

describe('a server that never answers', () => {
  const deadline = new AbortController();
  const timeout = vi.fn(() => deadline.signal);

  beforeEach(() => {
    vi.spyOn(AbortSignal, 'timeout').mockImplementation(timeout);
    fetchFn.mockImplementation((_url, init) => {
      const { promise, reject } = Promise.withResolvers<Response>();
      init?.signal?.addEventListener('abort', () => {
        reject(new DOMException('Aborted', 'AbortError'));
      });
      return promise;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gets ten seconds', async () => {
    const answers = Promise.all([read(), register()]);
    deadline.abort();

    expect(await answers).toEqual([{ kind: 'failed' }, { kind: 'failed' }]);
    expect(timeout.mock.calls).toEqual([[10_000], [10_000]]);
  });

  it('is asked no longer once nobody waits for the payment', async () => {
    timeout.mockReturnValue(new AbortController().signal);
    const leaving = new AbortController();

    const answer = read(leaving.signal);
    leaving.abort();

    expect(await answer).toEqual({ kind: 'failed' });
  });
});
