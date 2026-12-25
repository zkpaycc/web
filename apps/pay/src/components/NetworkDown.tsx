import { Alert, AlertActions, AlertDescription, AlertTitle } from '@zkpay/ui/components/alert';
import { Button } from '@zkpay/ui/components/button';
import { useAnnounce } from '@zkpay/ui/components/ui-provider';
import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { Retry } from '../use-verification.ts';

interface NetworkActionsProps {
  readonly caip2: string;
  /** Said aloud after an attempt that changed nothing, because the page looks the same as before. */
  readonly problem: string;
  readonly retry: Retry;
}

export function NetworkActions({ caip2, problem, retry: { isRunning, start } }: NetworkActionsProps) {
  const { warnings: text } = useText();
  const { changeSource } = usePayEnvironment();
  const announce = useAnnounce();
  const wasRunning = useRef(isRunning);

  useEffect(() => {
    if (wasRunning.current && !isRunning) announce(problem);
    wasRunning.current = isRunning;
  }, [isRunning, problem, announce]);

  return (
    <>
      <Button busy={isRunning} onClick={start}>
        {text.tryAgain}
      </Button>
      <Button
        variant="outline"
        onClick={() => {
          changeSource(caip2);
        }}
      >
        {text.changeSource}
      </Button>
    </>
  );
}

interface NetworkDownProps {
  readonly caip2: string;
  readonly networkName: string;
  readonly retry: Retry;
  readonly children: ReactNode;
}

export function NetworkDown({ caip2, networkName, retry, children }: NetworkDownProps) {
  const { warnings: text } = useText();
  const problem = text.networkDown(networkName);
  return (
    <Alert role="alert" variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>{problem}</AlertTitle>
      <AlertDescription className="text-foreground">{children}</AlertDescription>
      <AlertActions>
        <NetworkActions caip2={caip2} problem={problem} retry={retry} />
      </AlertActions>
    </Alert>
  );
}
