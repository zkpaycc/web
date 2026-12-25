// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiReference } from './ApiReference.tsx';
import { groupOperations, sampleOf, type OpenApiDocument } from './openapi.ts';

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
          kind: { type: 'string', enum: ['single', 'reusable'] },
          parent: { $ref: '#/components/schemas/Register' },
        },
      },
    },
  },
};

describe('groupOperations', () => {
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

describe('sampleOf', () => {
  it('builds a sample from examples and enums, and stops at a schema that contains itself', () => {
    expect(sampleOf(DOCUMENT, { $ref: '#/components/schemas/Register' })).toEqual({
      id: 'zkpay1abc',
      kind: 'single',
      parent: null,
    });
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
    expect(screen.getByText('Webhook events')).toBeTruthy();
    expect(screen.getByText(/Known values: single, reusable\./)).toBeTruthy();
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
});
