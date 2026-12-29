import { cn } from 'cn';
import { PlusIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { InlineCode } from '@zkpay/site/inline-code';
import { Prose } from '@zkpay/site/prose';
import { describeType, innerSchema, resolveSchema, type OpenApiDocument, type Schema } from './openapi.ts';

const CODE_OR_LINK = /(`[^`]+`|https:\/\/\S*[^\s.,)])/;

/** Text from the API document, where only code and links are marked up. */
export function RichText({ children }: { readonly children: string }) {
  return children.split(CODE_OR_LINK).map((part, index) => {
    if (part.startsWith('`')) return <InlineCode key={index}>{part.slice(1, -1)}</InlineCode>;
    if (part.startsWith('https://')) return <a key={index} href={part}>{part}</a>;
    return part;
  });
}

export interface Field {
  readonly name: string;
  readonly type: string;
  readonly isRequired: boolean;
  readonly note: string;
  /** What is inside, when it is an object or a list of them. */
  readonly inner?: Schema | undefined;
}

export function noteOf(schema: Schema): string {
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

interface FieldListProps {
  readonly document: OpenApiDocument;
  readonly fields: readonly Field[];
  readonly mark: 'optional' | 'required';
  /** What this list is inside of. A schema that contains itself is not drawn again. */
  readonly parents?: readonly Schema[];
  readonly className?: string;
}

export function FieldList({ document, fields, mark, parents = [], className }: FieldListProps) {
  return (
    <dl className={cn('divide-y border-y', className)}>
      {fields.map((field) => (
        <div key={field.name} className="py-3">
          <dt className="flex flex-wrap items-baseline gap-x-2.5">
            <code className="font-mono text-sm font-medium wrap-anywhere">{field.name}</code>{' '}
            <span className="text-xs text-muted-foreground">{field.type}</span>{' '}
            {field.isRequired === (mark === 'required') ? (
              <span className={cn('text-xs', mark === 'required' ? 'text-warning' : 'text-muted-foreground')}>
                {mark === 'required' ? 'required' : 'not always there'}
              </span>
            ) : null}
          </dt>
          {field.note === '' ? null : (
            <dd className="mt-1">
              <Prose className="prose-sm">
                <RichText>{field.note}</RichText>
              </Prose>
            </dd>
          )}
          {field.inner === undefined || parents.includes(field.inner) ? null : (
            <dd className="mt-2">
              <InnerFields document={document} name={field.name} schema={field.inner} mark={mark} parents={parents} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

interface InnerFieldsProps extends Required<Pick<FieldListProps, 'document' | 'mark' | 'parents'>> {
  readonly name: string;
  readonly schema: Schema;
}

function InnerFields({ document, name, schema, mark, parents }: InnerFieldsProps) {
  return (
    <FoldedFields title={`Fields of ${name}`}>
      <FieldList
        document={document}
        fields={fieldsOf(document, schema)}
        mark={mark}
        parents={[...parents, schema]}
        className="border-t border-b-0 px-3"
      />
    </FoldedFields>
  );
}

export function FoldedFields({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <details className="group/fields rounded-lg border open:bg-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:text-foreground sm:min-h-9 [&::-webkit-details-marker]:hidden">
        <PlusIcon aria-hidden="true" className="size-3.5 transition-transform group-open/fields:rotate-45" />
        {title}
      </summary>
      {children}
    </details>
  );
}
