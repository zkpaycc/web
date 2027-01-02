import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const GENERATED = path.join(
  path.dirname(fileURLToPath(import.meta.resolve('@zkpay/sdk/openapi'))),
  'api/types.gen.d.ts',
);

const source = fs.readFileSync(GENERATED, 'utf8');

export function knownValues(schema: string, field: string): string[] {
  const [, fields = ''] = source.split(`readonly ${schema}: {`);
  const [, list = ''] = new RegExp(`Known values: ([^\\n]+)\\n[^/]*\\*/\\s*readonly ${field}:`).exec(fields) ?? [];
  if (list === '') throw new Error(`The generated types have no known values for ${schema}.${field}`);
  return [...list.matchAll(/`([^`]+)`/g)].map(([, value = '']) => value);
}

function anchorOf(name: string): string {
  return `/api#${name.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-$/, '')}`;
}

export function apiAnchors(): string[] {
  const routes = [...source.matchAll(/^ {4}readonly "(\/v2\/[^"]+)": \{\n([\s\S]*?)^ {4}\};/gm)].flatMap(
    ([, route = '', operations = '']) =>
      [...operations.matchAll(/readonly (get|post|patch|put|delete): operations/g)].map(([, method = '']) =>
        anchorOf(`${method}-${route}`),
      ),
  );
  const events = knownValues('PaymentWebhookEnvelopeDto', 'type').map((type) => anchorOf(`event-${type}`));
  return [...routes, ...events];
}
