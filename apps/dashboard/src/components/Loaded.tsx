import { Button } from '@zkpay/ui/components/button';
import { Card, CardContent } from '@zkpay/ui/components/card';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import type { ReactElement, ReactNode } from 'react';
import type { Loading } from '../hooks/use-load.ts';
import { ErrorNotice } from './ErrorNotice.tsx';

export interface LoadedProps<T> {
  readonly loading: Loading<T>;
  readonly fallback?: ReactNode;
  readonly children: (data: T) => ReactNode;
}

export function LoadingNote(): ReactElement {
  return (
    <Card aria-busy="true">
      <CardContent className="gap-3">
        <span role="status" className="sr-only">
          Loading...
        </span>
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </CardContent>
    </Card>
  );
}

export function Loaded<T>({ loading, fallback, children }: LoadedProps<T>): ReactElement {
  const { state, reload } = loading;
  if (state.status === 'loading') return <>{fallback ?? <LoadingNote />}</>;
  if (state.status === 'ready') return <>{children(state.data)}</>;
  return (
    <div className="flex flex-col items-start gap-3">
      <ErrorNotice message={state.message} />
      <Button variant="outline" onClick={() => void reload()}>
        Try again
      </Button>
    </div>
  );
}
