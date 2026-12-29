import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { AlertTriangleIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import type { WebhookEndpoint } from '../api/types.ts';
import { Code, Time } from '../components/values.tsx';

export function EndpointHealth({
  endpoint: { url, status, failing_since: failingSince, disabled_at: disabledAt },
}: {
  readonly endpoint: WebhookEndpoint;
}): ReactElement | null {
  if (status !== 'failing' && status !== 'disabled') return null;
  const isDisabled = status === 'disabled';
  const since = isDisabled ? disabledAt : failingSince;
  return (
    <Alert variant={isDisabled ? 'destructive' : 'warning'}>
      <AlertTriangleIcon />
      <AlertDescription>
        <p>
          <Code long>{url}</Code> is {status}
          {since === null ? null : (
            <>
              {' '}
              since <Time at={since} />
            </>
          )}
          {isDisabled
            ? ' and gets no events.'
            : '. Each new event gets one try until one of them goes through.'}{' '}
          Fix the server, then send a test ping. A 2xx answer turns the endpoint on again.
        </p>
      </AlertDescription>
    </Alert>
  );
}
