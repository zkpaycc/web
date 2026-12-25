import { Banner } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';

/** Says what was just done. Shows nothing before that. */
export function DoneNotice({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div role="status">
      {children === undefined ? null : (
        <Banner tone="success" icon="check">
          {children}
        </Banner>
      )}
    </div>
  );
}
