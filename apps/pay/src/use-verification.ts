import { useEffect, useState } from 'react';
import { usePayEnvironment } from './environment.ts';
import { verifyPayment, type PaymentPipelineResult, type PaymentTerms } from './pipeline.ts';

export interface Retry {
  readonly isRunning: boolean;
  readonly start: () => void;
}

export interface Verification {
  readonly result: PaymentPipelineResult | undefined;
  readonly retry: Retry;
}

export function useVerification(terms: PaymentTerms, apiBaseUrl: string | null): Verification {
  const { options } = usePayEnvironment();
  const [attempt, setAttempt] = useState(0);
  const [isAsking, setIsAsking] = useState(true);
  const [result, setResult] = useState<PaymentPipelineResult>();

  useEffect(() => {
    let isWanted = true;
    setIsAsking(true);
    verifyPayment(terms, { ...options, apiBaseUrl }).then(
      (answer) => {
        if (!isWanted) return;
        setResult(answer);
        setIsAsking(false);
      },
      (error: unknown) => {
        // Thrown while rendering, it reaches the error boundary around the screen.
        setResult(() => {
          throw error;
        });
      },
    );
    return () => {
      isWanted = false;
    };
  }, [terms, options, apiBaseUrl, attempt]);

  return {
    result,
    retry: {
      isRunning: isAsking && result !== undefined,
      start: () => {
        setAttempt((count) => count + 1);
      },
    },
  };
}
