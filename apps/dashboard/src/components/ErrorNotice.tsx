import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { AlertTriangleIcon } from 'lucide-react';
import type { ReactElement } from 'react';

export function ErrorNotice({ message }: { readonly message: string | undefined }): ReactElement {
  return (
    <div role="alert" className="empty:sr-only">
      {message === undefined ? null : (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
