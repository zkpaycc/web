import { Banner } from '@zkpay/ui';
import type { ReactElement } from 'react';
import type { WebhookEndpoint } from '../api/types.ts';
import { Time } from '../components/values.tsx';

/** The only place where an owner learns that an endpoint gets nothing. */
export function EndpointHealth({
  endpoint: { url, status, failing_since: failingSince, disabled_at: disabledAt },
}: {
  readonly endpoint: WebhookEndpoint;
}): ReactElement | null {
  if (status !== 'failing' && status !== 'disabled') return null;
  const isDisabled = status === 'disabled';
  const since = isDisabled ? disabledAt : failingSince;
  return (
    <Banner tone={isDisabled ? 'danger' : 'warning'} icon="alert">
      {url}{' '}
      {isDisabled
        ? 'is disabled after 7 days of failed deliveries and gets no new events.'
        : 'is failing: nothing got through for at least 24 hours. After 7 days it is disabled.'}
      {since === null ? null : (
        <>
          {' '}
          Since <Time at={since} />.
        </>
      )}{' '}
      Fix the server, then send a test ping. A 2xx answer turns the endpoint on again.
    </Banner>
  );
}
