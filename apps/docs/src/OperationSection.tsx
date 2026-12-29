import { Fragment, type ReactNode } from 'react';
import { CodeBlock } from '@zkpay/site/code-block';
import { Prose } from '@zkpay/site/prose';
import { fieldsOf, FieldList, FoldedFields, noteOf, RichText, type Field } from './FieldList.tsx';
import { MethodBadge } from './MethodBadge.tsx';
import {
  curlOf,
  describeType,
  sampleBody,
  sampleEvent,
  type Answer,
  type OpenApiDocument,
  type Operation,
  type Parameter,
} from './openapi.ts';

const PARAMETER_TITLES: Readonly<Record<string, string>> = {
  path: 'Path parameters',
  query: 'Query parameters',
  header: 'Headers',
};

const toJson = (value: unknown): string => JSON.stringify(value, null, 2);

const isError = ({ statuses }: Answer): boolean => !statuses.some((status) => /^[23]/.test(status));

function Part({ title, children }: { readonly title: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h4 className="font-medium">{title}</h4>
      {children}
    </section>
  );
}

function fieldOfParameter(document: OpenApiDocument, parameter: Parameter): Field {
  const { name, required = false, description = '', schema = { type: 'string' } } = parameter;
  const note = noteOf({ ...schema, description: schema.description ?? description });
  return { name, type: describeType(document, schema), isRequired: required, note };
}

function ParameterParts({ document, parameters }: { readonly document: OpenApiDocument; readonly parameters: readonly Parameter[] }) {
  return Array.from(Map.groupBy(parameters, ({ in: place }) => place), ([place, group]) => (
    <Part key={place} title={PARAMETER_TITLES[place] ?? 'Parameters'}>
      <FieldList document={document} fields={group.map((one) => fieldOfParameter(document, one))} mark="required" />
    </Part>
  ));
}

function AnswerPart({ document, answer }: { readonly document: OpenApiDocument; readonly answer: Answer }) {
  const fields = answer.body === undefined ? [] : fieldsOf(document, answer.body.schema);
  return (
    <Part title={`Response ${answer.statuses.join(' or ')}`}>
      <Prose className="prose-sm">
        <p>
          <RichText>{answer.description || (answer.body === undefined ? 'No body.' : 'The request worked.')}</RichText>
        </p>
      </Prose>
      {fields.length === 0 ? null : (
        <FoldedFields title="Fields of the response">
          <FieldList document={document} fields={fields} mark="optional" className="border-t border-b-0 px-3" />
        </FoldedFields>
      )}
    </Part>
  );
}

function ErrorsPart({ answers }: { readonly answers: readonly Answer[] }) {
  return (
    <Part title="Errors">
      <Prose className="prose-sm">
        {answers.map(({ statuses, description }) => (
          <p key={statuses.join()}>
            <strong>{statuses.includes('default') ? 'Any other status' : statuses.join(' or ')}</strong>{' '}
            <RichText>{description}</RichText>
          </p>
        ))}
        <p>
          <a href="/errors">All error codes</a>
        </p>
      </Prose>
    </Part>
  );
}

/** Lets a long route break after a slash. */
function Route({ children }: { readonly children: string }) {
  return children.split(/(?<=\/)/).map((part, index) => (
    <Fragment key={index}>
      {part}
      <wbr />
    </Fragment>
  ));
}

interface OperationSectionProps {
  readonly document: OpenApiDocument;
  readonly operation: Operation;
}

function Samples({ document, operation }: OperationSectionProps) {
  if (operation.access === undefined) {
    const event = sampleEvent(document, operation);
    return event === undefined ? null : <CodeBlock language="json" title="Event">{toJson(event)}</CodeBlock>;
  }
  const answer = operation.responses.findLast((one) => !isError(one) && one.body !== undefined);
  return (
    <>
      <CodeBlock language="sh" title="Request">
        {curlOf(document, operation)}
      </CodeBlock>
      {answer?.body === undefined ? null : (
        <CodeBlock language="json" title={`Response ${answer.statuses.join(' or ')}`}>
          {toJson(sampleBody(document, answer.body))}
        </CodeBlock>
      )}
    </>
  );
}

/** What a route does on the left, a request and its response on the right. */
export function OperationSection({ document, operation }: OperationSectionProps) {
  const { id, method, name, summary, description, access, parameters, requestBody, responses } = operation;
  const errors = responses.filter(isError);
  const texts = [description, access ?? ''].filter((text) => text !== '');
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-16 border-t py-10">
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:gap-12">
        <div className="flex min-w-0 flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h3 id={`${id}-title`} className="text-xl font-semibold tracking-tight text-balance">
              <a href={`#${id}`} className="relative rounded-xs underline-offset-4 before:absolute before:inset-x-0 before:-inset-y-3 hover:underline">
                {summary}
              </a>
            </h3>
            <p className="flex flex-wrap items-center gap-2.5 text-sm">
              <MethodBadge method={method} />{' '}
              <code className="font-mono wrap-anywhere">
                <Route>{name}</Route>
              </code>
            </p>
            <Prose className="prose-sm">
              {texts.map((text) => (
                <p key={text}>
                  <RichText>{text}</RichText>
                </p>
              ))}
            </Prose>
          </div>
          <ParameterParts document={document} parameters={parameters} />
          {requestBody === undefined ? null : (
            <Part title="Body">
              <FieldList
                document={document}
                fields={fieldsOf(document, requestBody.schema)}
                mark={access === undefined ? 'optional' : 'required'}
              />
            </Part>
          )}
          {responses
            .filter((answer) => !isError(answer))
            .map((answer) => (
              <AnswerPart key={answer.statuses[0]} document={document} answer={answer} />
            ))}
          {errors.length === 0 ? null : <ErrorsPart answers={errors} />}
        </div>
        <div className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-20 xl:max-h-[calc(100dvh-6rem)] xl:self-start xl:overflow-y-auto">
          <Samples document={document} operation={operation} />
        </div>
      </div>
    </section>
  );
}
