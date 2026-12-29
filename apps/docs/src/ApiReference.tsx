import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Heading } from '@zkpay/site/heading';
import { Prose } from '@zkpay/site/prose';
import { Opening } from '@zkpay/site/text-page';
import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { ApiMenu, ApiMenuProblem } from './ApiMenu.tsx';
import { RichText } from './FieldList.tsx';
import { fetchOpenApiDocument, groupOperations, type OpenApiDocument, type OperationGroup } from './openapi.ts';
import { OperationSection } from './OperationSection.tsx';

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed'; readonly attempt: number; readonly isRetrying: boolean }
  | { readonly kind: 'ready'; readonly document: OpenApiDocument };

function useOpenApiDocument(url: string): { readonly state: LoadState; readonly retry: () => void } {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    const controller = new AbortController();
    fetchOpenApiDocument(url, controller.signal).then(
      (document) => {
        setState({ kind: 'ready', document });
      },
      () => {
        if (!controller.signal.aborted) setState({ kind: 'failed', attempt, isRetrying: false });
      },
    );
    return () => {
      controller.abort();
    };
  }, [url, attempt]);

  const retry = (): void => {
    setState({ kind: 'failed', attempt, isRetrying: true });
    setAttempt(attempt + 1);
  };
  return { state, retry };
}

export function ReferenceHead({ url }: { readonly url: string }) {
  return (
    <Opening className="max-w-3xl">
      <h1>API reference</h1>
      <p>
        Every route and webhook event, read from the <a href={url}>OpenAPI document</a> that the live API serves. Start
        with <a href="/api-basics">API basics</a> for keys, idempotency and rate limits.
      </p>
    </Opening>
  );
}

/** As high as the first route, so that nothing moves when it takes this place. */
export function ReferencePlaceholder() {
  return (
    <div aria-hidden="true" className="mt-12 noscript:hidden">
      <Skeleton className="mb-10 h-8 w-32" />
      <div className="grid gap-8 border-t py-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,27rem)] xl:gap-12">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-7 w-2/3" />
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-dvh" />
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}

interface LoadProblemProps {
  readonly url: string;
  readonly attempt: number;
  readonly isRetrying: boolean;
  readonly retry: () => void;
}

/** Its title is a new one after each attempt, so a screen reader says it again. */
function LoadProblem({ url, attempt, isRetrying, retry }: LoadProblemProps) {
  return (
    <Alert role="alert" variant="destructive" className="mt-10 max-w-3xl">
      <TriangleAlertIcon />
      <AlertTitle key={attempt}>The API document did not load</AlertTitle>
      <AlertDescription className="wrap-anywhere">It is at {url}.</AlertDescription>
      <AlertActions>
        <Button busy={isRetrying} onClick={retry}>
          Try again
        </Button>
      </AlertActions>
    </Alert>
  );
}

interface ReferenceProps {
  readonly document: OpenApiDocument;
  readonly groups: readonly OperationGroup[];
}

function Reference({ document, groups }: ReferenceProps) {
  useEffect(() => {
    if (window.location.hash.length > 1) {
      window.document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, []);

  return groups.map(({ title, description, operations }) => (
    <section key={title} className="mt-12">
      <Prose className="mb-10">
        <Heading title={title} />
        {description === '' ? null : (
          <p>
            <RichText>{description}</RichText>
          </p>
        )}
      </Prose>
      {operations.map((operation) => (
        <OperationSection key={operation.id} document={document} operation={operation} />
      ))}
    </section>
  ));
}

export function ApiReference({ url }: { readonly url: string }) {
  const { state, retry } = useOpenApiDocument(url);
  const page = useFocusAfterAlert(state.kind === 'failed');
  const groups = state.kind === 'ready' ? groupOperations(state.document) : [];
  return (
    <div ref={page}>
      <ReferenceHead url={url} />
      {state.kind === 'loading' ? (
        <>
          <p className="sr-only">Loading the API document...</p>
          <ReferencePlaceholder />
        </>
      ) : null}
      {state.kind === 'failed' ? (
        <>
          <ApiMenuProblem />
          <LoadProblem url={url} attempt={state.attempt} isRetrying={state.isRetrying} retry={retry} />
        </>
      ) : null}
      {state.kind === 'ready' ? (
        <>
          <ApiMenu groups={groups} />
          <Reference document={state.document} groups={groups} />
        </>
      ) : null}
    </div>
  );
}
