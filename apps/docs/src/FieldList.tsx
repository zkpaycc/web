import { cn } from 'cn';
import { PlusIcon } from 'lucide-react';
import { Prose } from '@zkpay/site/prose';
import { fieldsOf, type Field } from './fields.ts';
import type { OpenApiDocument, Schema } from './openapi.ts';
import { RichText } from './RichText.tsx';

interface FieldListProps {
  readonly document: OpenApiDocument;
  readonly fields: readonly Field[];
  readonly mark: 'optional' | 'required';
  readonly parents?: readonly Schema[];
  readonly className?: string;
}

export function FieldList({ document, fields, mark, parents = [], className }: FieldListProps) {
  return (
    <dl className={cn('divide-y border-y', className)}>
      {fields.map(({ name, type, isRequired, note, inner }) => (
        <div key={name} className="py-3">
          <dt className="flex flex-wrap items-baseline gap-x-2.5">
            <code className="font-mono text-sm font-medium wrap-anywhere">{name}</code>{' '}
            <span className="text-xs text-muted-foreground">{type}</span>{' '}
            {isRequired === (mark === 'required') ? (
              <span className={cn('text-xs', mark === 'required' ? 'text-warning' : 'text-muted-foreground')}>
                {mark === 'required' ? 'required' : 'not always there'}
              </span>
            ) : null}
          </dt>
          {note === '' ? null : (
            <dd className="mt-1">
              <Prose className="prose-sm">
                <RichText>{note}</RichText>
              </Prose>
            </dd>
          )}
          {inner === undefined || parents.includes(inner) ? null : (
            <dd className="mt-2">
              <FoldedFields
                title={`Fields of ${name}`}
                document={document}
                fields={fieldsOf(document, inner)}
                mark={mark}
                parents={[...parents, inner]}
              />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

interface FoldedFieldsProps extends Omit<FieldListProps, 'className'> {
  readonly title: string;
}

export function FoldedFields({ title, ...list }: FoldedFieldsProps) {
  return (
    <details className="group/fields rounded-lg border open:bg-card">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-lg px-3 text-sm text-muted-foreground hover:text-foreground sm:min-h-9 [&::-webkit-details-marker]:hidden">
        <PlusIcon aria-hidden="true" className="size-3.5 transition-transform duration-200 ease-out group-open/fields:rotate-45" />
        {title}
      </summary>
      <FieldList {...list} className="border-t border-b-0 px-3" />
    </details>
  );
}
