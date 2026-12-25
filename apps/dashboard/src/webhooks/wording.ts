import type { EventDelivery, WebhookEndpoint } from '../api/types.ts';

const ENDPOINT_STATES: Readonly<Record<string, string>> = {
  verifying: 'Waiting for its first answer',
  active: 'Active',
  failing: 'Failing',
  disabled: 'Disabled',
};

export function endpointState({ status }: Pick<WebhookEndpoint, 'status'>): string {
  return ENDPOINT_STATES[status] ?? status;
}

/** What was reached by adding an endpoint. Without an answer from its server it gets no events yet. */
export function wordsForNewEndpoint({ url, status }: WebhookEndpoint): string {
  return status === 'active'
    ? `${url} answered the test ping. It gets your events from now on.`
    : `${url} is saved, but it has not answered the test ping yet. It gets events once it answers with a 2xx status. You can send the ping again below.`;
}

const DELIVERY_STATES: Readonly<Record<string, string>> = {
  pending: 'On its way',
  retrying: 'Will be tried again',
  delivered: 'Delivered',
  failed: 'Not delivered',
};

export function wordsForDelivery(delivery: EventDelivery): string {
  const { status, attempt_count: tries, last_status_code: code, last_error: error } = delivery;
  const last = error ?? (code === null ? undefined : `status ${String(code)}`);
  const attempts = `${String(tries)} ${tries === 1 ? 'try' : 'tries'}`;
  return [DELIVERY_STATES[status] ?? status, attempts, last]
    .filter((part) => part !== undefined)
    .join(', ');
}

export function webhookSnippet(merchantId: string): string {
  return `import { createZkpay, isPaid } from '@zkpay/sdk';

const zkpay = createZkpay({
  destinations: { evm: 'YOUR_WALLET' },
});

const { event } = await zkpay.verifyWebhook(rawBody, headers, {
  isMyPayment: (id) => payments.has(id),
  expectedMerchantId: ${JSON.stringify(merchantId)},
});
const { payment } = event.data;
if (event.type === 'payment.confirmed' && payment !== undefined && isPaid(payment)) {
  await shipOnce(payment.id);
}`;
}
