import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { CircleCheckIcon } from 'lucide-react';
import type { ReactElement, ReactNode } from 'react';

export function DoneNotice({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div role="status" className="empty:sr-only">
      {children === undefined ? null : (
        <Alert variant="success">
          <CircleCheckIcon />
          <AlertDescription>{children}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
