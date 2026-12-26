import { Button } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';
import type { Loading } from '../hooks/use-load.ts';
import { ErrorNotice } from './ErrorNotice.tsx';

export interface LoadedProps<T> {
  readonly loading: Loading<T>;
  readonly children: (data: T) => ReactNode;
}

export function LoadingNote(): ReactElement {
  return <p role="status">Loading...</p>;
}

export function Loaded<T>({ loading, children }: LoadedProps<T>): ReactElement {
  const { state, reload } = loading;
  if (state.status === 'loading') return <LoadingNote />;
  if (state.status === 'ready') return <>{children(state.data)}</>;
  return (
    <div className="zk-stack zk-stack--sm">
      <ErrorNotice message={state.message} />
      <div>
        <Button onClick={() => void reload()}>Try again</Button>
      </div>
    </div>
  );
}
