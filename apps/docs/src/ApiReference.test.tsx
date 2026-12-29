// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiReference } from './ApiReference.tsx';
import { describeAccess, groupOperations, sampleBody, sampleOf, type OpenApiDocument } from './openapi.ts';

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
    expect(await screen.findByText('Register a payment')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 2 }).map(({ textContent }) => textContent)).toEqual([
      'Payments',
      'System',
      'Webhook events',
    ]);
    expect(screen.getByText(/Known values: single, per_customer\./)).toBeTruthy();
    expect(fetchMock.mock.calls[0]?.[0]).toBe(OPENAPI_URL);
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
