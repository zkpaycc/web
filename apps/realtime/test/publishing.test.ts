import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { startGoogle, type Google } from './google.ts';
import { newPaymentId, withTypo } from './payment-ids.ts';
import { publish, publishAs, relayClaims, secondsFromNow } from './relay.ts';
import { deployedWith, startService, type Service } from './service.ts';

const PAYMENT = newPaymentId();
const MAX_UPDATE_BYTES = 128 * 1024;

describe('the live-update service', () => {
  let google: Google;
  let service: Service;

  beforeAll(async () => {
    google = await startGoogle();
    service = await startService(deployedWith(google.keysUrl));
  }, 60_000);

  afterAll(async () => {
    await service.harness.close();
    await google.stop();
  });

  beforeEach(() => {
    service.harness.clearLogs();
  });

  it('tells which version runs', async () => {
    const answer = await fetch(`${service.origin}/healthz`);
    expect(await answer.json()).toEqual({ status: 'ok', service: 'realtime', version: 'v2.0.1' });
  });

  it('knows no other route', async () => {
    const answer = await fetch(`${service.origin}/v2/payments/${PAYMENT}`);
    expect(answer.status).toBe(404);
  });

  it.each(['https://accounts.google.com', 'accounts.google.com'])(
    'takes an update of the relay with a token of %s, also when nobody is watching',
    async (iss) => {
      const answer = await publishWith({ iss });
      expect(answer.status).toBe(200);
      expect(await answer.json()).toEqual({ delivered: 0 });
    },
  );

  it('takes an update by POST only', async () => {
    const answer = await fetch(`${service.origin}/internal/publish/${PAYMENT}`);
    expect(answer.status).toBe(405);
  });

  it.each([
    ['email', 'someone@zkpay.test', 'another account'],
    ['email_verified', false, 'an unverified address'],
    ['aud', 'https://somewhere.else', 'unexpected "aud" claim value'],
    ['iss', 'https://accounts.example.com', 'unexpected "iss" claim value'],
  ])('refuses a token whose %s is %s, and logs why', async (claim, value, reason) => {
    const answer = await publishWith({ [claim]: value });
    expect(answer.status).toBe(401);
    await expect.poll(() => logged()).toContain(reason);
  });

  it.each(['email', 'email_verified', 'aud', 'iss', 'iat', 'exp'])(
    'refuses a token without %s',
    async (claim) => {
      const answer = await publishWith({ [claim]: undefined });
      expect(answer.status).toBe(401);
    },
  );

  it.each([
    ['exp', -120],
    ['nbf', 120],
    ['iat', 120],
    ['iat', -7_200],
  ])('refuses a token whose %s is %i seconds from now', async (claim, seconds) => {
    const answer = await publishWith({ [claim]: secondsFromNow(seconds) });
    expect(answer.status).toBe(401);
  });

  it.each([
    ['exp', -30],
    ['nbf', 30],
    ['iat', 30],
  ])('takes a token whose %s is %i seconds from now, as clocks differ', async (claim, seconds) => {
    const answer = await publishWith({ [claim]: secondsFromNow(seconds) });
    expect(answer.status).toBe(200);
  });

  it.each([
    ['no token', () => undefined],
    ['a token that is none', () => 'Bearer abc.def.ghi'],
    ['its token under another name', (token: string) => `Basic ${token}`],
  ])('refuses a relay with %s', async (_what, authorizationFrom) => {
    const token = await google.sign(relayClaims());
    const answer = await publishAs(authorizationFrom(token), updateOf());
    expect(answer.status).toBe(401);
  });

  it('refuses a token that somebody else signed', async () => {
    const impostor = await startGoogle();
    onTestFinished(() => impostor.stop());
    const answer = await publish(updateOf(), impostor);
    expect(answer.status).toBe(401);
  });

  it('refuses a token that is nested too deep to read', async () => {
    const nested: unknown = JSON.parse(`${'['.repeat(3_000)}${']'.repeat(3_000)}`);
    const token = await google.sign(relayClaims(), { nested });
    const answer = await publishAs(`Bearer ${token}`, updateOf());
    expect(answer.status).toBe(401);
  });

  it('does not download the keys for each of several tokens with an unknown one', async () => {
    await publish(updateOf(), google);
    const before = google.downloads;
    for (const kid of ['a', 'b', 'c', 'd', 'e']) {
      const token = await google.sign(relayClaims(), { kid });
      const answer = await publishAs(`Bearer ${token}`, updateOf());
      expect(answer.status).toBe(401);
    }
    expect(google.downloads - before).toBeLessThanOrEqual(1);
  });

  it.each([
    ['an id with a typo', withTypo(PAYMENT)],
    ['a digest', 'a'.repeat(64)],
  ])('refuses an update for %s', async (_what, payment) => {
    const answer = await publish({ ...updateOf(), payment }, google);
    expect(answer.status).toBe(400);
  });

  it.each([
    ['takes', MAX_UPDATE_BYTES, 200],
    ['refuses', MAX_UPDATE_BYTES + 1, 413],
  ])('%s an update of %i bytes', async (_verb, totalBytes, status) => {
    const prefix = '{"version":2,"type":"payment.updated","payment":{"pad":"';
    const suffix = '"}}';
    const padLen = totalBytes - prefix.length - suffix.length;
    const answer = await publish(updateOf(`${prefix}${'x'.repeat(padLen)}${suffix}`), google);
    expect(answer.status).toBe(status);
  });

  it('refuses a multi-byte update over 128 KiB', async () => {
    const prefix = '{"version":2,"type":"payment.updated","payment":{"pad":"';
    const suffix = '"}}';
    const answer = await publish(
      updateOf(`${prefix}${'é'.repeat(MAX_UPDATE_BYTES / 2 + 1)}${suffix}`),
      google,
    );
    expect(answer.status).toBe(413);
  });

  it.each([
    ['invalid JSON', '{not-json'],
    ['missing version 2', '{"type":"payment.updated","payment":{}}'],
    ['wrong event type', '{"version":2,"type":"payment.state_changed","payment":{}}'],
    ['missing payment object', '{"version":2,"type":"payment.updated","payment":null}'],
  ])('refuses %s', async (_what, body) => {
    const answer = await publish(updateOf(body), google);
    expect(answer.status).toBe(400);
    expect(await answer.json()).toMatchObject({ error: { code: 'invalid_request' } });
  });

  async function publishWith(claims: Readonly<Record<string, unknown>>): Promise<Response> {
    return publishAs(`Bearer ${await google.sign(relayClaims(claims))}`, updateOf());
  }

  function updateOf(body = '{"version":2,"type":"payment.updated","payment":{}}') {
    return { origin: service.origin, payment: PAYMENT, body };
  }

  function logged(): string {
    return service.harness
      .getLogs()
      .map(({ message }) => message)
      .join('\n');
  }
});
