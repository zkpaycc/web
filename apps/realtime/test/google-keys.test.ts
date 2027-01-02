import type { RequestListener } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { describe, it } from 'vitest';
import { startGoogle } from './google.ts';
import { newPaymentId } from './payment-ids.ts';
import { publish, publishAs } from './relay.ts';
import { deployedWith, startService } from './service.ts';

const PAYMENT = newPaymentId();
const VALID_BODY = JSON.stringify({
  version: 2,
  type: 'payment.updated',
  payment: { id: PAYMENT, sequence: 1 },
});

describe.concurrent('the live-update service', { timeout: 90_000 }, () => {
  it.for<[string, RequestListener]>([
    ['are refused', (_request, response) => response.writeHead(503).end()],
    ['never come', () => undefined],
    ['are something else', (_request, response) => response.end('{}')],
  ])(
    'does not blame the token while the keys of Google %s',
    async ([, answer], { expect, onTestFinished }) => {
      const google = await startGoogle();
      onTestFinished(() => google.stop());
      const { origin, harness } = await startService(deployedWith(google.keysUrl));
      onTestFinished(() => harness.close());
      google.failWith(answer);
      expect((await publish({ origin, payment: PAYMENT, body: VALID_BODY }, google)).status).toBe(500);
      google.recover();
      expect((await publish({ origin, payment: PAYMENT, body: VALID_BODY }, google)).status).toBe(200);
    },
  );

  it('takes tokens with a new key, once it may download the keys again', async ({
    expect,
    onTestFinished,
  }) => {
    const google = await startGoogle();
    onTestFinished(() => google.stop());
    const { origin, harness } = await startService(deployedWith(google.keysUrl));
    onTestFinished(() => harness.close());
    expect((await publish({ origin, payment: PAYMENT, body: VALID_BODY }, google)).status).toBe(200);
    await google.changeKey();
    await sleep(31_000);
    expect((await publish({ origin, payment: PAYMENT, body: VALID_BODY }, google)).status).toBe(200);
  });

  it('takes no updates before a deploy has said whose', async ({ expect, onTestFinished }) => {
    const { origin, harness } = await startService();
    onTestFinished(() => harness.close());
    const update = { origin, payment: PAYMENT, body: VALID_BODY };
    expect((await publishAs('Bearer abc.def.ghi', update)).status).toBe(503);
  });
});
