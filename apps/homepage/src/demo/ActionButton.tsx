import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { useState, type ReactNode } from 'react';

interface ActionButtonProps {
  readonly onAction: () => Promise<void>;
  readonly children: ReactNode;
}

export function ActionButton({ onAction, children }: ActionButtonProps) {
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string>();

  const run = (): void => {
    setIsRunning(true);
    setError(undefined);
    onAction()
      .catch((caught: unknown) => {
        setError(caught instanceof Error ? caught.message : 'That did not work. Try again.');
      })
      .finally(() => {
        setIsRunning(false);
      });
  };

  return (
    <>
      {error === undefined ? null : (
        <Alert role="alert" variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <Button type="button" size="lg" busy={isRunning} onClick={run}>
        {children}
      </Button>
    </>
  );
}
