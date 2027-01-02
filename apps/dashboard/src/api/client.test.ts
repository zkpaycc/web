import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClient, ApiError } from './client.ts';

const BASE_URL = 'https://api.example';

const answers = vi.fn<typeof fetch>();
const onUnauthorized = vi.fn<() => void>();
const client = new ApiClient({ baseUrl: BASE_URL, token: 'a-token', onUnauthorized });

function json(status: number, body: unknown): Promise<Response> {
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
}

function refusal(status: number, error: object): Promise<Response> {
  return json(status, { error: { request_id: 'req_1', ...error } });
}

async function errorOf(sent: Promise<unknown>): Promise<ApiError> {
  const error: unknown = await sent.then(
    () => undefined,
    (reason: unknown) => reason,
  );
  if (error instanceof ApiError) return error;
  throw new Error('Expected an ApiError', { cause: error });
}

function neverAnswers(...[, init]: Parameters<typeof fetch>): Promise<Response> {
  return new Promise((_, reject) => {
    init?.signal?.addEventListener('abort', () => {
      reject(init.signal?.reason as Error);
    });
  });
}

describe('ApiClient', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', answers);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('puts values into the path and the query, and leaves out what is not set', async () => {
    answers.mockImplementation(() => json(200, {}));

    await client.get('/v2/payments/{id}', { path: { id: 'a/b?c' } });
    await client.get('/v2/payments', { query: { q: 'a b&c', status: undefined, livemode: false } });

    expect(answers.mock.calls.map(([url]) => url)).toEqual([
      `${BASE_URL}/v2/payments/a%2Fb%3Fc`,
      `${BASE_URL}/v2/payments?q=a+b%26c&livemode=false`,
    ]);
  });

  it('sends the token and a JSON body, and gives back the answer', async () => {
    answers.mockReturnValue(json(200, { tolerance_bps: 100 }));

    const settings = await client.patch('/v2/merchants/me/settings', { body: { tolerance_bps: 100 } });

    expect(settings).toEqual({ tolerance_bps: 100 });
    expect(answers.mock.lastCall?.[1]).toMatchObject({
      method: 'PATCH',
      headers: { Authorization: 'Bearer a-token', 'Content-Type': 'application/json' },
      body: '{"tolerance_bps":100}',
    });
  });

  it('reads an answer without a body', async () => {
    answers.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(client.delete('/v2/api-keys/{id}', { path: { id: '1' } })).resolves.toBeUndefined();
  });

  it('tells why a request was refused, and which field', async () => {
    answers.mockReturnValue(
      refusal(422, { code: 'destination_invalid', message: 'Not a wallet.', param: 'destination' }),
    );

    expect(await errorOf(client.get('/v2/destinations'))).toMatchObject({
      status: 422,
      code: 'destination_invalid',
      message: 'Not a wallet.',
      param: 'destination',
    });
  });

  it('has words for an error page that is not JSON', async () => {
    answers.mockResolvedValue(new Response('<h1>Bad gateway</h1>', { status: 502 }));

    expect(await errorOf(client.get('/v2/destinations'))).toMatchObject({
      status: 502,
      message: 'zkpay answered with error 502. Try again in a moment.',
    });
  });

  it.each([
    ['nothing answers', () => Promise.reject(new TypeError('Failed to fetch'))],
    ['the answer breaks off', () => Promise.resolve(new Response('{"data": ['))],
    ['the answer takes too long', neverAnswers],
  ])('says that no answer came when %s', async (_, fetching) => {
    answers.mockImplementation(fetching);

    expect(await errorOf(client.get('/v2/destinations', { timeoutMs: 5 }))).toMatchObject({
      status: 0,
      code: 'no_answer',
      message: 'No answer from zkpay. Check your connection and try again.',
    });
  });

  it('passes on that the caller called the request off', async () => {
    answers.mockImplementation(neverAnswers);
    const caller = new AbortController();

    const sent = client.get('/v2/destinations', { signal: caller.signal });
    caller.abort();

    await expect(sent).rejects.toBe(caller.signal.reason);
  });

  it('reports a token that is no longer good', async () => {
    answers.mockReturnValue(refusal(401, { code: 'unauthorized', message: 'Sign in again.' }));

    await errorOf(client.get('/v2/destinations'));

    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('reports nothing when a request without a token is refused', async () => {
    answers.mockReturnValue(refusal(401, { code: 'signin_invalid', message: 'Sign-in failed.' }));
    const signedOut = new ApiClient({ baseUrl: BASE_URL, onUnauthorized });

    await errorOf(signedOut.get('/v2/auth/nonce'));

    expect(onUnauthorized).not.toHaveBeenCalled();
  });
});
