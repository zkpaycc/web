import { MAX_ID_TEXT_LENGTH } from '@zkpay/core';
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { CheckoutPage, openStalledPage, readUntil } from './checkout-page.ts';
import { startGoogle, type Google } from './google.ts';
import { longestPaymentId, newPaymentId, withTypo } from './payment-ids.ts';
import { publish } from './relay.ts';
import { deployedWith, startService, type Service } from './service.ts';

const UPDATE = JSON.stringify({
  version: 2,
  type: 'payment.updated',
  payment: { status: 'paid' },
});
const OTHER_UPDATE = JSON.stringify({
  version: 2,
  type: 'payment.updated',
  payment: { status: 'waiting' },
});
const PAD_PREFIX = '{"version":2,"type":"payment.updated","payment":{"pad":"';
const PAD_SUFFIX = '"}}';
const LARGEST_UPDATE = `${PAD_PREFIX}${'x'.repeat(128 * 1024 - PAD_PREFIX.length - PAD_SUFFIX.length)}${PAD_SUFFIX}`;

describe('checkout pages', () => {
  let google: Google;
  let service: Service;
  let payment: string;

  beforeAll(async () => {
    google = await startGoogle();
    service = await startService(deployedWith(google.keysUrl));
  }, 60_000);

  afterAll(async () => {
    await service.harness.close();
    await google.stop();
  });

  beforeEach(() => {
    payment = newPaymentId();
  });

  it('all get an update of their payment, unchanged', async () => {
    const pages = await openMany(3);
    expect(await tell(UPDATE)).toBe(3);
    for (const page of pages) expect(await page.receive()).toEqual([UPDATE]);
  });

  it('get nothing that is published for another payment', async () => {
    const page = await open();
    await tell(OTHER_UPDATE, newPaymentId());
    await tell(UPDATE);
    expect(await page.receive()).toEqual([UPDATE]);
  });

  it('get an answer to a ping, and to nothing else', async () => {
    const page = await open();
    page.send('hello');
    page.send('ping');
    expect(await page.receive()).toEqual(['pong']);
  });

  it('still get updates after the channel of their payment slept', async () => {
    const page = await open();
    await service.harness
      .getWorker()
      .evictDurableObject('PaymentChannelDO', { name: payment, webSockets: 'hibernate' });
    await tell(UPDATE);
    expect(await page.receive()).toEqual([UPDATE]);
  });

  it('are not counted once they are closed', async () => {
    const [closed] = await openMany(2);
    await closed?.close();
    expect(await tell(UPDATE)).toBe(1);
  });

  it('that stop reading are dropped, and the others miss nothing', async () => {
    const page = await open();
    const stalled = await openStalledPage({ origin: service.origin, payment });
    onTestFinished(() => {
      stalled.destroy();
    });
    let updates = 1;
    while ((await tell(LARGEST_UPDATE)) === 2) updates += 1;
    await readUntil('too_slow', stalled);
    expect(await tell(UPDATE)).toBe(1);
    expect((await page.receive(updates + 1)).at(-1)).toBe(UPDATE);
  }, 60_000);

  it('can be 1,000 for one payment', async () => {
    const pages = await openMany(1_000);
    expect(await statusOfNewPage(payment)).toBe(429);
    expect(await tell(UPDATE)).toBe(1_000);
    for (const page of pages) expect(await page.receive()).toEqual([UPDATE]);
  }, 60_000);

  it('open for an id in upper case, as in a QR code', async () => {
    const page = await open(payment.toUpperCase());
    await tell(UPDATE);
    expect(await page.receive()).toEqual([UPDATE]);
  });

  it('open for the longest id there can be', async () => {
    const longest = longestPaymentId();
    expect(longest).toHaveLength(MAX_ID_TEXT_LENGTH);
    const page = await open(longest);
    await tell(UPDATE, longest);
    expect(await page.receive()).toEqual([UPDATE]);
  });

  it.each([
    ['an id with a typo', withTypo(newPaymentId())],
    ['a digest', 'a'.repeat(64)],
  ])('do not open for %s', async (_what, id) => {
    expect(await statusOfNewPage(id)).toBe(400);
  });

  it('need a WebSocket', async () => {
    const answer = await fetch(`${service.origin}/v2/payments/${payment}/ws`);
    expect(answer.status).toBe(426);
  });

  function open(id = payment): Promise<CheckoutPage> {
    return CheckoutPage.open({ origin: service.origin, payment: id });
  }

  function openMany(count: number): Promise<CheckoutPage[]> {
    return CheckoutPage.openMany(count, { origin: service.origin, payment });
  }

  async function statusOfNewPage(id: string): Promise<number> {
    const answer = await service.harness.fetch(`/v2/payments/${id}/ws`, {
      headers: { upgrade: 'websocket' },
    });
    return answer.status;
  }

  async function tell(body: string, id = payment): Promise<number> {
    const answer = await publish({ origin: service.origin, payment: id, body }, google);
    const { delivered } = (await answer.json()) as { delivered: number };
    return delivered;
  }
});
