import {
  describeType,
  innerSchema,
  resolveSchema,
  type OpenApiDocument,
  type Parameter,
  type Schema,
} from './openapi.ts';

export interface Field {
  readonly name: string;
  readonly type: string;
  readonly isRequired: boolean;
  readonly note: string;
  readonly inner?: Schema | undefined;
}

function noteOf(schema: Schema): string {
  const values = schema['x-known-values'] ?? schema.enum ?? [];
  const description = schema.description ?? '';
  const isListed = values.every((value) => description.includes(String(value)));
  const list = isListed ? '' : `Known values: ${values.map((value) => `\`${String(value)}\``).join(', ')}.`;
  return [description, list].filter(Boolean).join(/[.:]$/.test(description) ? ' ' : '. ');
}

export function fieldsOf(document: OpenApiDocument, schema: Schema): Field[] {
  const { properties = {}, required = [] } = innerSchema(document, schema);
  return Object.entries(properties).map(([name, property]) => {
    const inner = innerSchema(document, property);
    return {
      name,
      type: describeType(document, property),
      isRequired: required.includes(name),
      note: noteOf(resolveSchema(document, property)),
      inner: inner.properties === undefined ? undefined : inner,
    };
  });
}

export function fieldOfParameter(document: OpenApiDocument, parameter: Parameter): Field {
  const { name, required = false, description = '', schema = { type: 'string' } } = parameter;
  const note = noteOf({ ...schema, description: schema.description ?? description });
  return { name, type: describeType(document, schema), isRequired: required, note };
}
