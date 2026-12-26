import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Heading, headingId } from '@zkpay/site/heading';
import { Prose } from '@zkpay/site/prose';
import { Opening, TextPage } from '@zkpay/site/text-page';
import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { useFocusAfterAlert } from '@zkpay/ui/lib/use-focus-after-alert';
import { OperationDetails, RichText } from './OperationDetails.tsx';
import { fetchOpenApiDocument, groupOperations, type OpenApiDocument, type OperationGroup } from './openapi.ts';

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

export function ApiReferenceOpening({ url }: { readonly url: string }) {
  return (
    <>
      <h1>API reference</h1>
      <p>
        Built from the <a href={url}>OpenAPI document</a> the live API serves. Read <a href="/api-basics">API basics</a>{' '}
        first for keys, errors and limits.
      </p>
    </>
  );
}

export function ReferencePlaceholder() {
  return (
    <div aria-hidden="true" className="-mt-4 xl:mt-0 noscript:hidden">
      <Skeleton className="mb-10 h-11.5 rounded-lg xl:hidden" />
      <Skeleton className="h-56 sm:h-28" />
      <Skeleton className="mt-10 mb-4 h-8 w-32" />
      <Skeleton className="h-dvh rounded-xl" />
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
    <Alert role="alert" variant="destructive">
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
  const { description } = document.info;

  useEffect(() => {
    if (window.location.hash.length > 1) {
      window.document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, []);

  return (
    <>
      {description === undefined ? null : (
        <Prose>
          <p>
            <RichText>{description}</RichText>
          </p>
        </Prose>
      )}
      {groups.map(({ title, operations }) => (
        <section key={title}>
          <Prose>
            <Heading title={title} />
          </Prose>
          <div className="divide-y rounded-xl border bg-card text-card-foreground">
            {operations.map((operation) => (
              <OperationDetails key={operation.id} document={document} operation={operation} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

export function ApiReference({ url }: { readonly url: string }) {
  const { state, retry } = useOpenApiDocument(url);
  const page = useFocusAfterAlert(state.kind === 'failed');
  const groups = state.kind === 'ready' ? groupOperations(state.document) : [];
  return (
    <div ref={page}>
      <TextPage
        opening={
          <Opening>
            <ApiReferenceOpening url={url} />
          </Opening>
        }
        sections={groups.map(({ title }) => ({ id: headingId(title), title }))}
      >
        {state.kind === 'loading' ? (
          <>
            <p className="sr-only">Loading the API document...</p>
            <ReferencePlaceholder />
          </>
        ) : null}
        {state.kind === 'failed' ? (
          <LoadProblem url={url} attempt={state.attempt} isRetrying={state.isRetrying} retry={retry} />
        ) : null}
        {state.kind === 'ready' ? <Reference document={state.document} groups={groups} /> : null}
      </TextPage>
    </div>
  );
}
