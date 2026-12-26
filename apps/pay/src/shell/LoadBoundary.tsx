import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { TriangleAlertIcon } from 'lucide-react';
import { Component, Suspense, type ReactNode } from 'react';
import { useText } from '../language.tsx';

function LoadFailed() {
  const { pages: text } = useText();
  return (
    <Alert role="alert" variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>{text.loadFailed}</AlertTitle>
      <AlertDescription>{text.loadFailedNext}</AlertDescription>
      <AlertActions>
        <Button
          onClick={() => {
            window.location.reload();
          }}
        >
          {text.reload}
        </Button>
      </AlertActions>
    </Alert>
  );
}

function Loading() {
  const { pages: text } = useText();
  return (
    <div role="status" className="flex flex-col gap-4">
      <span className="sr-only">{text.loading}</span>
      <Skeleton className="h-9 w-2/3 max-w-sm" />
      <Skeleton className="h-48 rounded-2xl" />
    </div>
  );
}

interface LoadBoundaryProps {
  readonly children: ReactNode;
  readonly loading?: ReactNode;
  readonly failed?: ReactNode;
}

export class LoadBoundary extends Component<LoadBoundaryProps, { readonly hasFailed: boolean }> {
  static getDerivedStateFromError(): { readonly hasFailed: boolean } {
    return { hasFailed: true };
  }

  override state = { hasFailed: false };

  override render(): ReactNode {
    const { children, loading = <Loading />, failed = <LoadFailed /> } = this.props;
    return this.state.hasFailed ? failed : <Suspense fallback={loading}>{children}</Suspense>;
  }
}
