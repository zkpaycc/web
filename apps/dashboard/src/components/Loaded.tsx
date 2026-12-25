import { Button } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';
import type { Loading } from '../hooks/use-load.ts';
import { ErrorNotice } from './ErrorNotice.tsx';

export interface LoadedProps<T> {
  readonly loading: Loading<T>;
  readonly children: (data: T) => ReactNode;
}

/** The three states of something that is loaded. A failure is never shown as an empty list. */
export function Loaded<T>({ loading, children }: LoadedProps<T>): ReactElement {
  const { state, reload } = loading;
  if (state.status === 'loading') return <p role="status">Loading...</p>;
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
