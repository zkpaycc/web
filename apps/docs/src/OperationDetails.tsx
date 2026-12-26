import { ChevronDownIcon } from 'lucide-react';
import { Fragment, type ComponentProps, type ReactNode } from 'react';
import { CodeBlock } from '@zkpay/site/code-block';
import { InlineCode } from '@zkpay/site/inline-code';
import { Prose } from '@zkpay/site/prose';
import { Badge } from '@zkpay/ui/components/badge';
import {
  describeType,
  resolveSchema,
  sampleBody,
  type Answer,
  type JsonBody,
  type OpenApiDocument,
  type Operation,
  type Parameter,
  type Schema,
} from './openapi.ts';

const METHOD_LOOKS: Readonly<Record<string, ComponentProps<typeof Badge>['variant']>> = {
  GET: 'info',
  POST: 'success',
  PATCH: 'warning',
  PUT: 'warning',
  DELETE: 'destructive',
};

const CODE_OR_LINK = /(`[^`]+`|https:\/\/\S*[^\s.,)])/;

/** Text from the API document, where only code and links are marked up. */
export function RichText({ children }: { readonly children: string }) {
  return children.split(CODE_OR_LINK).map((part, index) => {
    if (part.startsWith('`')) return <InlineCode key={index}>{part.slice(1, -1)}</InlineCode>;
    if (part.startsWith('https://')) return <a key={index} href={part}>{part}</a>;
    return part;
  });
}

interface Field {
  readonly name: string;
  readonly type: string;
  readonly isRequired: boolean;
  readonly note: string;
}

function FieldList({ fields, mark }: { readonly fields: readonly Field[]; readonly mark: (field: Field) => string }) {
  return (
    <dl className="divide-y border-y">
      {fields.map((field) => (
        <div key={field.name} className="flex flex-col gap-1 py-2.5">
          <dt className="flex flex-wrap items-baseline gap-x-2.5">
            <code className="font-mono text-sm font-medium wrap-anywhere">{field.name}</code>{' '}
            <span className="text-xs text-muted-foreground">{[field.type, mark(field)].filter(Boolean).join(', ')}</span>
          </dt>
          {field.note === '' ? null : (
            <dd>
              <Prose className="prose-sm">
                <RichText>{field.note}</RichText>
              </Prose>
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const markRequired = ({ isRequired }: Field): string => (isRequired ? 'required' : '');
const markOptional = ({ isRequired }: Field): string => (isRequired ? '' : 'not always there');

function noteOf(schema: Schema): string {
  const values = schema['x-known-values'] ?? schema.enum ?? [];
  const list = values.length > 0 ? `Known values: ${values.map(String).join(', ')}.` : '';
  return [schema.description ?? '', list].join(' ').trim();
}

function fieldOfParameter(document: OpenApiDocument, parameter: Parameter): Field {
  const { name, in: place, required = false, description = '', schema = { type: 'string' } } = parameter;
  return {
    name,
    type: `${describeType(document, schema)} in the ${place}`,
    isRequired: required,
    note: [description, noteOf(schema)].join(' ').trim(),
  };
}

function fieldsOf(document: OpenApiDocument, schema: Schema): Field[] {
  const { properties = {}, required = [] } = resolveSchema(document, schema);
  return Object.entries(properties).map(([name, property]) => ({
    name,
    type: describeType(document, property),
    isRequired: required.includes(name),
    note: noteOf(resolveSchema(document, property)),
  }));
}

function Part({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-medium">{title}</h3>
      {children}
    </section>
  );
}

interface BodyPartProps {
  readonly document: OpenApiDocument;
  readonly title: string;
  readonly body: JsonBody;
  readonly mark: (field: Field) => string;
}

function BodyPart({ document, title, body, mark }: BodyPartProps) {
  const fields = fieldsOf(document, body.schema);
  return (
    <Part title={title}>
      <CodeBlock language="json">{JSON.stringify(sampleBody(document, body), null, 2)}</CodeBlock>
      {fields.length > 0 ? <FieldList fields={fields} mark={mark} /> : null}
    </Part>
  );
}

interface AnswerPartProps {
  readonly document: OpenApiDocument;
  readonly answer: Answer;
}

function AnswerPart({ document, answer: { statuses, description, body } }: AnswerPartProps) {
  const title = `Response ${statuses.join(' or ')}`;
  if (body !== undefined) return <BodyPart document={document} title={title} body={body} mark={markOptional} />;
  return (
    <Part title={title}>
      <p className="text-sm text-muted-foreground">{description === '' ? 'No body.' : description}</p>
    </Part>
  );
}

function Route({ children }: { readonly children: string }) {
  return children.split(/(?<=\/)/).map((part, index) => (
    <Fragment key={index}>
      {part}
      <wbr />
    </Fragment>
  ));
}

interface OperationDetailsProps {
  readonly document: OpenApiDocument;
  readonly operation: Operation;
}

export function OperationDetails({ document, operation }: OperationDetailsProps) {
  const { id, method, name, summary, description, access, parameters, requestBody, responses } = operation;
  const isEvent = access === undefined;
  return (
    <details
      id={id}
      open={window.location.hash === `#${id}`}
      onToggle={({ currentTarget }) => {
        if (currentTarget.open) window.history.replaceState(null, '', `#${id}`);
      }}
      className="group/operation scroll-mt-20"
    >
      <summary className="@container m-1 flex list-none items-start gap-3 rounded-lg px-3 py-2.5 hover:bg-accent sm:items-center [&::-webkit-details-marker]:hidden">
        <span className="grid min-w-0 flex-1 grid-cols-1 items-center gap-x-3 gap-y-1.5 text-sm @3xs:grid-cols-[auto_minmax(0,1fr)] @lg:grid-cols-[4.5rem_minmax(0,1fr)] @lg:gap-x-4 @lg:gap-y-0">
          <Badge variant={METHOD_LOOKS[method] ?? 'default'} className="justify-center @lg:row-span-2 @lg:w-full">
            {method}
          </Badge>{' '}
          <code className="font-mono font-medium wrap-anywhere">
            <Route>{name}</Route>
          </code>{' '}
          <span className="text-pretty text-muted-foreground @3xs:col-span-2 @lg:col-span-1">{summary}</span>
        </span>
        <ChevronDownIcon
          aria-hidden="true"
          className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-open/operation:rotate-180 sm:mt-0"
        />
      </summary>
      <div className="flex flex-col gap-8 border-t px-4 pt-5 pb-6">
        <Prose className="prose-sm">
          {[description, access ?? '']
            .filter((text) => text !== '')
            .map((text) => (
              <p key={text}>
                <RichText>{text}</RichText>
              </p>
            ))}
        </Prose>
        {parameters.length > 0 ? (
          <Part title="Parameters">
            <FieldList
              fields={parameters.map((parameter) => fieldOfParameter(document, parameter))}
              mark={markRequired}
            />
          </Part>
        ) : null}
        {requestBody === undefined ? null : (
          <BodyPart document={document} title="Body" body={requestBody} mark={isEvent ? markOptional : markRequired} />
        )}
        {responses.map((answer) => (
          <AnswerPart key={answer.statuses[0]} document={document} answer={answer} />
        ))}
      </div>
    </details>
  );
}
