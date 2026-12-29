import type { Page } from '@playwright/test';
import type { OpenApiDocument } from '../src/openapi.ts';

const DOCUMENT_URL = 'https://api.zkpay.cc/v2/openapi.json';

const PAYMENT = {
  type: 'object',
  required: ['deposit_address'],
  properties: {
    deposit_address: { type: 'string', example: `0x${'ab12'.repeat(16)}` },
    destination_retired_at: { type: ['string', 'null'] },
    settlement_status: { type: 'string', description: 'Such as 10000000000000000000', enum: ['none', 'forwarded'] },
  },
};
const ANSWER = { content: { 'application/json': { schema: PAYMENT } } };

const DOCUMENT: OpenApiDocument = {
  openapi: '3.1.0',
  servers: [{ url: 'https://api.zkpay.cc' }],
  tags: [{ name: 'Payments', description: 'Create payments and see what has arrived.' }],
  info: { title: 'zkpay API', description: 'This is the HTTP API and the signed webhook events it sends. '.repeat(6) },
  paths: {
    '/v2/payments': {
      get: {
        summary: 'List payments',
        tags: ['Payments'],
        security: [{ apiKey: ['payments:read'] }],
        parameters: [
          {
            name: 'limit',
            in: 'query',
            description: 'See https://docs.zkpay.cc/api-basics.',
            schema: { type: 'integer' },
          },
        ],
        responses: { '200': ANSWER },
      },
      post: { summary: 'Create a payment', tags: ['Payments'], requestBody: ANSWER, responses: { '201': ANSWER } },
    },
    '/v2/webhook-endpoints/{id}': {
      delete: { summary: 'Delete an endpoint', tags: ['Webhooks'], responses: { '204': {} } },
      patch: { summary: 'Change the URL of an endpoint', tags: ['Webhooks'] },
    },
  },
  webhooks: { 'payment.wrong_network': { post: { summary: 'Money arrived on another network', requestBody: ANSWER } } },
};

export const serveApiDocument = (page: Page): Promise<unknown> =>
  page.route(DOCUMENT_URL, (route) => route.fulfill({ json: DOCUMENT, headers: { 'access-control-allow-origin': '*' } }));

export const failApiDocument = (page: Page): Promise<unknown> => page.route(DOCUMENT_URL, (route) => route.abort());
