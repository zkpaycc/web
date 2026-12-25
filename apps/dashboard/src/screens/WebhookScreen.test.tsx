// @vitest-environment jsdom
import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { PaymentEvent } from '../api/types.ts';
import { endpointWith } from '../../test/fake-api.ts';
import { closeBrowser, openApp, signedInOwner, type World } from '../../test/open-app.tsx';
import { paymentWith } from '../../test/payments.ts';
import { click, follow, heading, rowsOf } from '../../test/page.ts';

const TABLE = 'Events for this endpoint, the newest first';

describe('WebhookScreen', () => {
  let world: World;
  let event: PaymentEvent;

  beforeEach(async () => {
    world = await signedInOwner();
    world.merchant.endpoints = [endpointWith(), endpointWith({ id: 'endpoint-2' })];
    const { id } = await paymentWith();
    event = {
      id: 'evt-1',
      type: 'payment.confirmed',
      payment: id,
      created_at: '2026-12-18T14:10:00Z',
      deliveries: [
        {
          id: 'delivery-1',
          endpoint_id: 'endpoint-1',
          status: 'retrying',
          attempt_count: 2,
          last_status_code: 503,
          last_error: null,
          envelope_version: 2,
        },
      ],
    };
    world.merchant.events = [event];
  });

  afterEach(closeBrowser);

  async function open(path = '/webhooks/endpoint-1'): Promise<void> {
    openApp(world.api, path);
    await screen.findByRole('table', { name: TABLE });
  }

  it('shows how each event went for this endpoint', async () => {
    await open();

    expect(rowsOf(TABLE)[0]?.slice(1, 5)).toEqual([
      'payment.confirmed',
      expect.stringMatching(/^zkp/),
      'Test',
      'Will be tried again, 2 tries, status 503',
    ]);
    expect(world.api.callsTo('GET', '/v2/events')[0]?.query).toEqual({ endpoint: 'endpoint-1' });
  });

  it('opens a test payment in test mode, also from a page in live mode', async () => {
    await open();

    const cell = within(screen.getByRole('table', { name: TABLE })).getByRole('link');

    expect(cell.getAttribute('href')).toBe(`/test/payments/${event.payment ?? ''}`);
  });

  it('sends an event again to this endpoint only', async () => {
    await open();

    click('Send again');

    await waitFor(() => {
      expect(world.api.callsTo('POST', '/v2/events/evt-1/resend')).toMatchObject([
        { body: { endpoint_id: 'endpoint-1' } },
      ]);
    });
  });

  it('goes through all events, a page at a time', async () => {
    world.merchant.events = Array.from({ length: 30 }, (_, index) => ({
      ...event,
      id: `evt-${String(index)}`,
    }));
    await open();

    follow('Older');

    await waitFor(() => {
      expect(rowsOf(TABLE)).toHaveLength(5);
    });
    expect(window.location.pathname).toBe('/webhooks/endpoint-1');
  });

  it('says so when there is no such endpoint', async () => {
    openApp(world.api, '/webhooks/endpoint-9');

    await waitFor(() => {
      expect(heading()).toBe('There is no such page');
    });
  });
});
