import { useEffect, useState, type ReactElement } from 'react';
import { Button } from '@zkpay/ui';
import {
  describeType,
  fetchOpenApiDocument,
  groupOperations,
  resolveSchema,
  sampleOf,
  type OpenApiDocument,
  type Operation,
  type Parameter,
  type Schema,
} from './openapi.ts';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly document: OpenApiDocument };

function useOpenApiDocument(url: string): { readonly state: LoadState; readonly retry: () => void } {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchOpenApiDocument(url, controller.signal).then(
      (document) => {
        setState({ kind: 'ready', document });
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: 'failed' });
      },
    );
    return () => {
      controller.abort();
    };
  }, [url, attempt]);

  const retry = (): void => {
    setState({ kind: 'loading' });
    setAttempt((previous) => previous + 1);
  };
  return { state, retry };
}

interface FieldRow {
  readonly name: string;
  readonly type: string;
  readonly required: boolean;
  readonly note: string;
}

function FieldTable({ rows }: { readonly rows: readonly FieldRow[] }): ReactElement {
  return (
    <div className="zk-table-wrap" role="group" aria-label="Table" tabIndex={0}>
      <table className="zk-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Type</th>
            <th scope="col">Notes</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.name}>
              <td>
                <code>{row.name}</code>
              </td>
              <td>{row.type}</td>
              <td>{[row.required ? 'Required.' : 'Optional.', row.note].join(' ').trim()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function valuesNote(schema: Schema): string {
  const values = schema['x-known-values'] ?? schema.enum ?? [];
  const list = values.length > 0 ? `Known values: ${values.map(String).join(', ')}.` : '';
  return [schema.description ?? '', list].join(' ').trim();
}

function parameterRow(document: OpenApiDocument, parameter: Parameter): FieldRow {
  const schema = parameter.schema ?? { type: 'string' };
  return {
    name: parameter.name,
    type: describeType(document, schema),
    required: parameter.required ?? false,
    note: [`In ${parameter.in}.`, parameter.description ?? '', valuesNote(schema)].join(' ').trim(),
  };
}

function bodyRows(document: OpenApiDocument, schema: Schema): FieldRow[] {
  const resolved = resolveSchema(document, schema);
  return Object.entries(resolved.properties ?? {}).map(([name, child]) => ({
    name,
    type: describeType(document, child),
    required: resolved.required?.includes(name) ?? false,
    note: valuesNote(resolveSchema(document, child)),
  }));
}

function BodySection({
  document,
  title,
  schema,
}: {
  readonly document: OpenApiDocument;
  readonly title: string;
  readonly schema: Schema;
}): ReactElement {
  const rows = bodyRows(document, schema);
  return (
    <>
      <h3>{title}</h3>
      {rows.length > 0 ? <FieldTable rows={rows} /> : null}
      <pre tabIndex={0}>{JSON.stringify(sampleOf(document, schema), null, 2)}</pre>
    </>
  );
}

function OperationDetails({
  document,
  operation,
}: {
  readonly document: OpenApiDocument;
  readonly operation: Operation;
}): ReactElement {
  return (
    <details className="docs-operation" id={operation.id} open={window.location.hash === `#${operation.id}`}>
      <summary>
        <span className="zk-badge">{operation.method}</span> <code>{operation.name}</code>
        <span className="docs-operation__summary">{operation.summary}</span>
      </summary>
      <div className="docs-operation__body">
        {operation.parameters.length > 0 ? (
          <>
            <h3>Parameters</h3>
            <FieldTable rows={operation.parameters.map((parameter) => parameterRow(document, parameter))} />
          </>
        ) : null}
        {operation.requestSchema !== undefined ? (
          <BodySection document={document} title="Body" schema={operation.requestSchema} />
        ) : null}
        {operation.responses.map((response) =>
          response.schema !== undefined ? (
            <BodySection
              key={response.status}
              document={document}
              title={`Response ${response.status}`}
              schema={response.schema}
            />
          ) : (
            <p key={response.status}>
              Response <code>{response.status}</code> {response.description}
            </p>
          ),
        )}
      </div>
    </details>
  );
}

function Reference({ document }: { readonly document: OpenApiDocument }): ReactElement {
  useEffect(() => {
    if (window.location.hash.length > 1) {
      window.document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, []);

  return (
    <>
      {document.info.description !== undefined ? <p>{document.info.description}</p> : null}
      {groupOperations(document).map((group) => (
        <section key={group.title}>
          <h2>{group.title}</h2>
          {group.operations.map((operation) => (
            <OperationDetails key={operation.id} document={document} operation={operation} />
          ))}
        </section>
      ))}
    </>
  );
}

export function ApiReference({ url }: { readonly url: string }): ReactElement {
  const { state, retry } = useOpenApiDocument(url);
  return (
    <>
      <h1>API reference</h1>
      <p>
        Built from the <a href={url}>OpenAPI document</a> the live API serves. Read{' '}
        <a href="/api-basics">API basics</a> first for keys, errors and limits.
      </p>
      {state.kind === 'loading' ? (
        <>
          <p role="status">Loading the API document...</p>
          <noscript>
            <p>This list needs JavaScript. The OpenAPI document has all of it.</p>
          </noscript>
        </>
      ) : null}
      {state.kind === 'failed' ? (
        <div role="alert" className="zk-banner zk-banner--danger">
          <div className="zk-banner__body">
            <p>Could not load the API document from {url}.</p>
            <Button onClick={retry}>Try again</Button>
          </div>
        </div>
      ) : null}
      {state.kind === 'ready' ? <Reference document={state.document} /> : null}
    </>
  );
}
