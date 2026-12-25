import { Banner } from '@zkpay/ui';
import type { ReactElement } from 'react';

/** Shows nothing while there is no error. */
export function ErrorNotice({ message }: { readonly message: string | undefined }): ReactElement {
  return (
    <div role="alert">
      {message === undefined ? null : (
        <Banner tone="danger" icon="alert">
          {message}
        </Banner>
      )}
    </div>
  );
}
