export interface Schema {
  readonly $ref?: string;
  readonly type?: string | readonly string[];
  readonly description?: string;
  readonly example?: unknown;
  readonly enum?: readonly unknown[];
  readonly nullable?: boolean;
  readonly items?: Schema;
  readonly properties?: Readonly<Record<string, Schema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean | Schema;
  readonly anyOf?: readonly Schema[];
  readonly 'x-known-values'?: readonly string[];
}

export interface Parameter {
  readonly name: string;
  readonly in: string;
  readonly required?: boolean;
  readonly description?: string;
  readonly schema?: Schema;
}

interface Body {
  readonly description?: string;
  readonly content?: Readonly<Record<string, { readonly schema?: Schema }>>;
}

interface OperationObject {
  readonly summary?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly parameters?: readonly Parameter[];
  readonly requestBody?: Body;
  readonly responses?: Readonly<Record<string, Body>>;
}

type PathItem = Readonly<Record<string, OperationObject>>;

export interface OpenApiDocument {
  readonly openapi: string;
  readonly info: { readonly title: string; readonly description?: string };
  readonly paths: Readonly<Record<string, PathItem>>;
  readonly webhooks?: Readonly<Record<string, PathItem>>;
  readonly components?: { readonly schemas?: Readonly<Record<string, Schema>> };
}

export interface Operation {
  readonly id: string;
  readonly method: string;
  readonly name: string;
  readonly summary: string;
  readonly parameters: readonly Parameter[];
  readonly requestSchema: Schema | undefined;
  readonly responses: readonly {
    readonly status: string;
    readonly description: string;
    readonly schema: Schema | undefined;
  }[];
}

export interface OperationGroup {
  readonly title: string;
  readonly operations: readonly Operation[];
}

const WEBHOOK_GROUP_TITLE = 'Webhook events';

function jsonSchema(body: Body | undefined): Schema | undefined {
  return body?.content?.['application/json']?.schema;
}

function toOperation(method: string, name: string, operation: OperationObject): Operation {
  return {
    id: `${method}-${name}`.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-$/, ''),
    method: method.toUpperCase(),
    name,
    summary: operation.summary ?? '',
    parameters: operation.parameters ?? [],
    requestSchema: jsonSchema(operation.requestBody),
    responses: Object.entries(operation.responses ?? {}).map(([status, body]) => ({
      status,
      description: body.description ?? '',
      schema: jsonSchema(body),
    })),
  };
}

export function groupOperations(document: OpenApiDocument): OperationGroup[] {
  const byTag = new Map<string, Operation[]>();
  for (const [path, item] of Object.entries(document.paths)) {
    for (const [method, operation] of Object.entries(item)) {
      const tag = operation.tags?.[0] ?? 'Other';
      byTag.set(tag, [...(byTag.get(tag) ?? []), toOperation(method, path, operation)]);
    }
  }
  const groups = [...byTag].map(([title, operations]) => ({ title, operations }));

  const events = Object.entries(document.webhooks ?? {}).flatMap(([event, item]) =>
    Object.values(item).map((operation) => ({
      ...toOperation('event', event, operation),
      responses: [],
    })),
  );
  return events.length > 0 ? [...groups, { title: WEBHOOK_GROUP_TITLE, operations: events }] : groups;
}

export function resolveSchema(document: OpenApiDocument, schema: Schema): Schema {
  const name = schema.$ref?.replace('#/components/schemas/', '');
  if (name === undefined) return schema;
  return document.components?.schemas?.[name] ?? {};
}

export function describeType(document: OpenApiDocument, schema: Schema): string {
  const resolved = resolveSchema(document, schema);
  if (resolved.anyOf !== undefined) {
    return resolved.anyOf.map((option) => describeType(document, option)).join(' or ');
  }
  const names = typeof resolved.type === 'string' ? [resolved.type] : (resolved.type ?? ['object']);
  const base = names
    .map((name) =>
      name === 'array' && resolved.items !== undefined
        ? `array of ${describeType(document, resolved.items)}`
        : name,
    )
    .join(' or ');
  return resolved.nullable === true ? `${base} or null` : base;
}

/** Builds a sample body out of the `example` values in the document. */
export function sampleOf(
  document: OpenApiDocument,
  schema: Schema,
  parents: readonly Schema[] = [],
): unknown {
  const resolved = resolveSchema(document, schema);
  if (resolved.example !== undefined) return resolved.example;
  if (parents.includes(resolved)) return null;
  const sample = (child: Schema): unknown => sampleOf(document, child, [...parents, resolved]);

  if (resolved.anyOf?.[0] !== undefined) return sample(resolved.anyOf[0]);
  if (resolved.enum !== undefined) return resolved.enum[0];
  if (resolved.items !== undefined) return [sample(resolved.items)];
  if (resolved.properties !== undefined) {
    return Object.fromEntries(
      Object.entries(resolved.properties).map(([name, child]) => [name, sample(child)]),
    );
  }
  const samples: Readonly<Record<string, unknown>> = { string: 'string', number: 0, integer: 0, boolean: true, object: {} };
  return typeof resolved.type === 'string' ? (samples[resolved.type] ?? null) : null;
}

function isOpenApiDocument(value: unknown): value is OpenApiDocument {
  return (
    typeof value === 'object' &&
    value !== null &&
    'openapi' in value &&
    'paths' in value &&
    typeof value.paths === 'object'
  );
}

export async function fetchOpenApiDocument(url: string, signal: AbortSignal): Promise<OpenApiDocument> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
  const body: unknown = await response.json();
  if (!isOpenApiDocument(body)) throw new Error('Not an OpenAPI document');
  return body;
}
