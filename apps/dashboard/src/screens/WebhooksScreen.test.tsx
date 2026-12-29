// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { copiedTexts } from '../../test/clipboard.ts';
import { endpointWith } from '../../test/fake-api.ts';
import {
  closeBrowser,
  openApp,
  signedInOwner,
  signedInStaff,
  type World,
} from '../../test/open-app.tsx';
import { click, fill, rowsOf, signShownText, valueOf } from '../../test/page.ts';

const TABLE = 'Your webhook endpoints';
const URL_FIELD = 'HTTPS address of your endpoint';
const HOOK = 'https://shop.example/hook';

describe('WebhooksScreen', () => {
  let world: World;

  beforeEach(async () => {
    world = await signedInOwner();
    world.merchant.endpoints = [endpointWith({ url: 'https://till.example/hook' })];
  });

  afterEach(closeBrowser);

  async function open(): Promise<void> {
    openApp(world.api, '/webhooks');
    await screen.findByRole('table', { name: TABLE });
  }

  it('gives the account id before anything else, and in the sample code', async () => {
    await open();

    expect(screen.getByText(world.merchant.id)).toBeDefined();
    expect(screen.getByRole('main').textContent).toContain(
      `expectedMerchantId: "${world.merchant.id}"`,
    );
  });

  it('adds an endpoint, and says that it still has to answer', async () => {
    await open();
    fill(URL_FIELD, HOOK);
    click('Add it with one signature');

    const text = await signShownText();

    expect(
      await screen.findByText(/^https:\/\/shop\.example\/hook is saved, but it has not answered/),
    ).toBeDefined();
    expect(text).toContain(`URL: ${HOOK}`);
    expect(rowsOf(TABLE)[0]?.slice(0, 2)).toEqual([HOOK, 'Waiting for its first answer']);
    expect(valueOf(URL_FIELD)).toBe('');
  });

  it('says that an endpoint gets events when it has answered', async () => {
    await open();
    fill(URL_FIELD, HOOK);
    click('Add it with one signature');
    world.api.failNext('POST', '/v2/webhook-endpoints', {
      status: 201,
      body: endpointWith({ url: HOOK }),
    });
    await signShownText();

    expect(await screen.findByText(/answered the test ping\. It gets your events/)).toBeDefined();
  });

  it('refuses an address without https before the owner signs', async () => {
    await open();
    fill(URL_FIELD, 'http://shop.example/hook');
    click('Add it with one signature');

    expect(await screen.findByText(/It has to start with https:\/\//)).toBeDefined();
    expect(world.api.callsTo('POST', '/v2/auth/actions')).toEqual([]);
  });

  it.each([
    ['failing', { failing_since: '2026-12-18T10:00:00Z' }, /is failing since .*Dec.*\. Each new event gets one try/],
    ['disabled', { disabled_at: '2026-12-19T10:00:00Z' }, /is disabled since .*Dec.* and gets no events/],
  ])('warns about an endpoint that is %s, and since when', async (status, since, words) => {
    world.merchant.endpoints = [endpointWith({ status, ...since })];
    await open();

    expect(screen.getByText(/A 2xx answer turns the endpoint on again/).textContent).toMatch(words);
  });

  it('sends a ping, and promises no answer', async () => {
    await open();

    click('Send test ping');

    expect(await screen.findByText(/^The ping is on its way/)).toBeDefined();
    expect(world.api.callsTo('POST', '/v2/webhook-endpoints/endpoint-1/ping')).toHaveLength(1);
  });

  it('says so when a ping was not sent', async () => {
    await open();
    world.api.failNext('POST', '/v2/webhook-endpoints/endpoint-1/ping', { status: 429 });

    click('Send test ping');

    expect(await screen.findByText(/error 429/)).toBeDefined();
    expect(screen.queryByText(/^The ping is on its way/)).toBeNull();
  });

  it('copies the account id', async () => {
    const copied = copiedTexts();
    await open();

    click('Copy account id');

    await waitFor(() => {
      expect(copied).toEqual([world.merchant.id]);
    });
  });
});

describe('WebhooksScreen for staff', () => {
  afterEach(closeBrowser);

  it('shows the endpoints, with nothing to add or test', async () => {
    const { api, merchant } = await signedInStaff();
    merchant.endpoints = [endpointWith()];
    openApp(api, '/webhooks');

    await screen.findByRole('table', { name: TABLE });
    expect(rowsOf(TABLE)).toHaveLength(1);
    expect(screen.queryByLabelText(URL_FIELD)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Send test ping' })).toBeNull();
  });
});
