// @vitest-environment jsdom
import { execFileSync } from 'node:child_process';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiReference } from './ApiReference.tsx';
import {
  curlOf,
  describeAccess,
  groupOperations,
  innerSchema,
  sampleBody,
  sampleEvent,
  sampleOf,
  type OpenApiDocument,
  type Operation,
} from './openapi.ts';
import { API_MENU_ID } from './paths.ts';

const OPENAPI_URL = 'https://api.example.test/v2/openapi.json';

const DOCUMENT: OpenApiDocument = {
  openapi: '3.1.0',
  info: { title: 'Test API', description: 'A test API.' },
  paths: {
    '/v2/payments': {
      post: {
        summary: 'Register a payment',
        tags: ['Payments'],
        parameters: [{ name: 'Idempotency-Key', in: 'header', schema: { type: 'string' } }],
        requestBody: { content: { 'application/json': { schema: { $ref: '#/components/schemas/Register' } } } },
        responses: { '201': { description: 'Created' } },
      },
    },
    '/livez': { get: { summary: 'Liveness probe', tags: ['System'] } },
  },
  webhooks: { 'payment.seen': { post: { summary: 'Transfer detected' } } },
  components: {
    schemas: {
      Register: {
        type: 'object',
        required: ['id'],
        properties: {
          id: { type: 'string', example: 'zkpay1abc' },
          kind: { type: 'string', enum: ['single', 'per_customer'] },
          parent: { $ref: '#/components/schemas/Register' },
        },
      },
    },
  },
};

describe('groupOperations', () => {
  it('gives statuses with the same answer one entry', () => {
    const payment = { content: { 'application/json': { schema: { $ref: '#/components/schemas/Register' } } } };
    const responses = { '200': payment, '201': payment, '204': { description: 'Nothing changed' } };
    const [group] = groupOperations({ ...DOCUMENT, paths: { '/v2/payments': { post: { responses } } }, webhooks: {} });

    expect(group?.operations[0]?.responses.map(({ statuses, description }) => [statuses, description])).toEqual([
      [['200', '201'], ''],
      [['204'], 'Nothing changed'],
    ]);
  });

  it('groups routes by tag and puts webhook events last', () => {
    expect(
      groupOperations(DOCUMENT).map((group) => [group.title, group.operations.map((op) => op.name)]),
    ).toEqual([
      ['Payments', ['/v2/payments']],
      ['System', ['/livez']],
      ['Webhook events', ['payment.seen']],
    ]);
  });
});

describe('describeAccess', () => {
  it.each([
    ['nothing', undefined, 'Works without a token.'],
    ['an empty list of tokens', [], 'Works without a token.'],
    ['a sign-in', [{ session: [] }], 'Needs a wallet sign-in.'],
    ['a sign-in of the owner', [{ session: ['owner'] }], 'Needs a wallet sign-in as the owner.'],
    [
      'a key or a sign-in',
      [{ apiKey: ['payments:read'] }, { session: [] }],
      'Needs an API key with `payments:read` or a wallet sign-in.',
    ],
    [
      'a token if the caller has one',
      [{ session: [] }, {}, { apiKey: ['payments:write'] }],
      'Works without a token. Also takes a wallet sign-in or an API key with `payments:write`.',
    ],
    ['a kind of token that this page does not know', [{ mtls: [] }], 'Needs mtls.'],
  ])('says it for a route that needs %s', (_case, security, sentence) => {
    expect(describeAccess(security)).toBe(sentence);
  });
});

describe('sampleOf', () => {
  it('builds a sample from examples and enums, and stops at a schema that contains itself', () => {
    expect(sampleOf(DOCUMENT, { $ref: '#/components/schemas/Register' })).toEqual({
      id: 'zkpay1abc',
      kind: 'single',
      parent: null,
    });
  });
});

describe('sampleBody', () => {
  const schema = { $ref: '#/components/schemas/Register' };

  it('shows the body that the document gives as an example', () => {
    expect(sampleBody(DOCUMENT, { schema, examples: { short: { value: { kind: 'per_customer' } } } })).toEqual({ kind: 'per_customer' });
  });

  it('builds one when the document gives none', () => {
    expect(sampleBody(DOCUMENT, { schema })).toEqual({ id: 'zkpay1abc', kind: 'single', parent: null });
  });
});

describe('sampleEvent', () => {
  it('names the event itself in a body that many events share', () => {
    const body = { content: { 'application/json': { schema: { properties: { type: { example: 'payment.confirmed' } } } } } };
    const [group] = groupOperations({ ...DOCUMENT, paths: {}, webhooks: { 'payment.seen': { post: { requestBody: body } } } });

    expect(sampleEvent(DOCUMENT, group?.operations[0] as Operation)).toEqual({ type: 'payment.seen' });
  });
});

describe('innerSchema', () => {
  const inside = { type: 'object', properties: { id: { type: 'string' } } };

  it.each([
    ['an object', inside],
    ['a list', { type: 'array', items: inside }],
    ['an object that may be missing', { anyOf: [{ type: 'null' }, inside] }],
    ['a reference with a description of its own', { allOf: [inside], description: 'Mine' }],
  ])('finds the fields inside %s', (_case, schema) => {
    expect(innerSchema(DOCUMENT, schema).properties).toEqual(inside.properties);
  });

  it('finds none inside a plain value', () => {
    expect(innerSchema(DOCUMENT, { type: 'string' }).properties).toBeUndefined();
  });
});

describe('curlOf', () => {
  const requestOf = (path: string, method: string, operation: object): string[] => {
    const document = { ...DOCUMENT, servers: [{ url: 'https://api.example.test' }], webhooks: {}, paths: { [path]: { [method]: operation } } };
    const command = curlOf(document, groupOperations(document)[0]?.operations[0] as Operation);
    const script = `ZKPAY_API_KEY=key ZKPAY_SESSION_TOKEN=session; curl() { for argument in "$@"; do printf '%s\\0' "$argument"; done; }\n${command}`;
    return execFileSync('sh', ['-c', script], { encoding: 'utf8' }).split('\0').slice(0, -1);
  };

  it('sends a body that has a quote in it in one piece', () => {
    const value = { note: "it's paid" };
    const requestBody = { content: { 'application/json': { examples: { one: { value } } } } };
    const [url, , type, , body = ''] = requestOf('/v2/payments', 'post', { requestBody, security: [{}, { apiKey: [] }] });

    expect([url, type]).toEqual(['https://api.example.test/v2/payments', 'Content-Type: application/json']);
    expect(JSON.parse(body)).toEqual(value);
  });

  it('fills in only what the route cannot do without', () => {
    const parameters = [
      { name: 'id', in: 'path', required: true },
      { name: 'from', in: 'query', required: true, schema: { example: '2027-01-01T00:00:00Z' } },
      { name: 'limit', in: 'query' },
      { name: 'x-nonce', in: 'header', required: true },
    ];

    expect(requestOf('/v2/keys/{id}', 'delete', { parameters, security: [{ session: [] }] })).toEqual([
      '-X',
      'DELETE',
      'https://api.example.test/v2/keys/ID?from=2027-01-01T00%3A00%3A00Z',
      '-H',
      'Authorization: Bearer session',
      '-H',
      'x-nonce: X_NONCE',
    ]);
  });

  it('prefers an API key where a sign-in works too', () => {
    expect(requestOf('/v2/payments', 'get', { security: [{ session: [] }, { apiKey: ['payments:read'] }] })).toContain(
      'Authorization: Bearer key',
    );
  });
});

describe('ApiReference', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('renders the reference from the document the API serves', async () => {
    fetchMock.mockResolvedValue(Response.json(DOCUMENT));
    render(<ApiReference url={OPENAPI_URL} />);
    expect(await screen.findByRole('heading', { name: 'Register a payment' })).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
      'Payments',
      'System',
      'Webhook events',
    ]);
    expect(document.getElementById('post-v2-payments')?.textContent).toContain('Known values: single, per_customer.');
    expect(fetchMock.mock.calls[0]?.[0]).toBe(OPENAPI_URL);
  });

  it('lists every route by its title and every event by its name in the menu', async () => {
    document.body.insertAdjacentHTML('beforeend', `<div id="${API_MENU_ID}"></div>`);
    const menu = document.getElementById(API_MENU_ID) as HTMLElement;
    fetchMock.mockResolvedValue(Response.json(DOCUMENT));
    render(<ApiReference url={OPENAPI_URL} />);

    const links = await within(menu).findAllByRole('link');
    expect(links.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['#post-v2-payments', 'Register a paymentPOST'],
      ['#get-livez', 'Liveness probeGET'],
      ['#event-payment-seen', 'payment.seen'],
    ]);
    for (const { hash } of links as HTMLAnchorElement[]) expect(document.querySelector(hash)).not.toBeNull();
    menu.remove();
  });

  it.each([
    ['the API is unreachable', () => Promise.reject(new TypeError('network'))],
    ['the API answers an error', () => Promise.resolve(new Response('no', { status: 503 }))],
    ['the answer is not an OpenAPI document', () => Promise.resolve(Response.json({ error: {} }))],
  ])('shows an error when %s, and loads after a retry', async (_case, failure) => {
    fetchMock.mockImplementationOnce(failure).mockResolvedValueOnce(Response.json(DOCUMENT));
    render(<ApiReference url={OPENAPI_URL} />);
    expect((await screen.findByRole('alert')).textContent).toContain(OPENAPI_URL);

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Register a payment')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the button while it tries again, and hands its focus to the page once that worked', async () => {
    const answer = Promise.withResolvers<Response>();
    fetchMock.mockRejectedValueOnce(new TypeError('network')).mockReturnValueOnce(answer.promise);
    const { container } = render(<ApiReference url={OPENAPI_URL} />);
    const button = await screen.findByRole('button', { name: 'Try again' });
    button.focus();
    fireEvent.click(button);

    expect(document.activeElement).toBe(button);
    expect(button.getAttribute('aria-busy')).toBe('true');

    answer.resolve(Response.json(DOCUMENT));
    await screen.findByText('Register a payment');
    expect(document.activeElement).toBe(container.firstElementChild);
  });

  it('says the problem again when a retry changed nothing', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('network')));
    render(<ApiReference url={OPENAPI_URL} />);
    const message = await screen.findByText('The API document did not load');

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await vi.waitFor(() => {
      expect(screen.getByText('The API document did not load')).not.toBe(message);
    });
    expect(screen.getByRole('alert').contains(screen.getByText('The API document did not load'))).toBe(true);
  });

  it('says what each route needs, and nothing of the kind about an event', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        ...DOCUMENT,
        paths: {
          '/v2/payments': { get: { summary: 'List payments', security: [{ apiKey: ['payments:read'] }, { session: [] }] } },
          '/livez': { get: { summary: 'Liveness probe' } },
        },
      }),
    );
    render(<ApiReference url={OPENAPI_URL} />);
    await screen.findByText('List payments');

    const textOf = (id: string): string | null | undefined => document.getElementById(id)?.textContent;
    expect(textOf('get-v2-payments')).toContain('Needs an API key with payments:read or a wallet sign-in.');
    expect(textOf('get-livez')).toContain('Works without a token.');
    expect(textOf('event-payment-seen')).not.toMatch(/token|key|sign-in/);
  });

  it('shows the example of a body that comes without a schema', async () => {
    const body = { content: { 'application/json': { examples: { one: { value: { id: 'evt_1' } } } } } };
    fetchMock.mockResolvedValue(
      Response.json({ ...DOCUMENT, paths: { '/v2/events': { get: { summary: 'List events', responses: { 200: body } } } } }),
    );
    render(<ApiReference url={OPENAPI_URL} />);
    await screen.findByText('List events');

    expect(document.getElementById('get-v2-events')?.textContent).toContain('"id": "evt_1"');
  });

  it('shows the longer description of an event, with its code and its link', async () => {
    const description = 'Not sent while `amount_status` is `below_minimum`: https://docs.example.test/amounts.';
    fetchMock.mockResolvedValue(
      Response.json({
        ...DOCUMENT,
        webhooks: { 'payment.partial': { post: { summary: 'The payment is short', description } } },
      }),
    );
    render(<ApiReference url={OPENAPI_URL} />);

    expect((await screen.findByText('amount_status')).closest('code')?.textContent).toBe('amount_status');
    expect(screen.getByRole('link', { name: 'https://docs.example.test/amounts', hidden: true })).toHaveProperty(
      'href',
      'https://docs.example.test/amounts',
    );
  });
});
