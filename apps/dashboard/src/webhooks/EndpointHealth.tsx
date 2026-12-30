import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { AlertTriangleIcon } from 'lucide-react';
import type { ReactElement } from 'react';
import type { WebhookEndpoint } from '../api/types.ts';
import { Code, Time } from '../components/values.tsx';

export function EndpointHealth({
  endpoint: { url, status, failing_since: failingSince },
}: {
  readonly endpoint: WebhookEndpoint;
}): ReactElement | null {
  if (status !== 'failing') return null;
  return (
    <Alert variant="warning">
      <AlertTriangleIcon />
      <AlertDescription>
        <p>
          <Code long>{url}</Code> is failing
          {failingSince === null ? null : (
            <>
              {' '}
              since <Time at={failingSince} />
            </>
          )}
          . Each new event gets one try until one of them goes through. Fix the server, then send
          a test ping. A 2xx answer turns the endpoint on again.
        </p>
      </AlertDescription>
    </Alert>
  );
}
