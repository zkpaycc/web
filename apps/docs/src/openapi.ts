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

export interface JsonBody {
  readonly schema: Schema;
  readonly examples?: Readonly<Record<string, { readonly value: unknown }>>;
}

interface BodyObject {
  readonly description?: string;
  readonly content?: { readonly 'application/json'?: Partial<JsonBody> };
}

type SecurityRequirement = Readonly<Record<string, readonly string[]>>;

interface OperationObject {
  readonly summary?: string;
  readonly description?: string;
  readonly security?: readonly SecurityRequirement[];
  readonly tags?: readonly string[];
  readonly parameters?: readonly Parameter[];
  readonly requestBody?: BodyObject;
  readonly responses?: Readonly<Record<string, BodyObject>>;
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
  readonly description: string;
  readonly access: string | undefined;
  readonly parameters: readonly Parameter[];
  readonly requestBody: JsonBody | undefined;
  readonly responses: readonly Answer[];
}

export interface Answer {
  readonly statuses: readonly string[];
  readonly description: string;
  readonly body: JsonBody | undefined;
}

export interface OperationGroup {
  readonly title: string;
  readonly operations: readonly Operation[];
}

const WEBHOOK_GROUP_TITLE = 'Webhook events';

const TOKEN_NAMES: Readonly<Record<string, string>> = {
  apiKey: 'an API key',
  session: 'a wallet sign-in',
};

function describeToken([scheme, needs]: readonly [string, readonly string[]]): string {
  const name = TOKEN_NAMES[scheme] ?? scheme;
  if (needs.length === 0) return name;
  if (scheme === 'session') return `${name} as the ${needs.join(' and ')}`;
  return `${name} with ${needs.map((scope) => `\`${scope}\``).join(' and ')}`;
}

export function describeAccess(security: readonly SecurityRequirement[] = []): string {
  const choices = security.map((requirement) => Object.entries(requirement).map(describeToken).join(' and '));
  const tokens = choices.filter((choice) => choice !== '').join(' or ');
  if (tokens === '') return 'Works without a token.';
  return choices.includes('') ? `Works without a token. Also takes ${tokens}.` : `Needs ${tokens}.`;
}

function jsonBodyOf({ content }: BodyObject): JsonBody | undefined {
  const body = content?.['application/json'];
  return body && { schema: {}, ...body };
}

/** Statuses with the same answer share one entry. */
function toAnswers(responses: Readonly<Record<string, BodyObject>>): Answer[] {
  const byAnswer = Map.groupBy(Object.entries(responses), ([, answer]) => JSON.stringify(answer));
  return Array.from(byAnswer.values(), (group) => {
    const answer = group[0]?.[1] ?? {};
    return {
      statuses: group.map(([status]) => status),
      description: answer.description ?? '',
      body: jsonBodyOf(answer),
    };
  });
}

function toOperation(method: string, name: string, operation: OperationObject): Operation {
  return {
    id: `${method}-${name}`.replace(/[^a-zA-Z0-9]+/g, '-').replace(/-$/, ''),
    method: method.toUpperCase(),
    name,
    summary: operation.summary ?? '',
    description: operation.description ?? '',
    access: describeAccess(operation.security),
    parameters: operation.parameters ?? [],
    requestBody: jsonBodyOf(operation.requestBody ?? {}),
    responses: toAnswers(operation.responses ?? {}),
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
      access: undefined,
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

export function sampleBody(document: OpenApiDocument, { schema, examples = {} }: JsonBody): unknown {
  return Object.values(examples)[0]?.value ?? sampleOf(document, schema);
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
