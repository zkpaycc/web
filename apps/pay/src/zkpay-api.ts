import type { Payment, RegisterPaymentRequest } from '@zkpay/sdk';

/** `sequence` grows with every change of a payment. `@zkpay/sdk` 2.2.0 doesn't know it yet. */
export type ZkpayPayment = Payment & { readonly sequence: number };

export type PaymentAnswer =
  | { readonly kind: 'payment'; readonly payment: ZkpayPayment }
  | { readonly kind: 'not_registered' }
  | { readonly kind: 'failed'; readonly retryAfterMs?: number | undefined };

const WHOLE_NUMBER_RE = /^\d+$/;
const ANSWER_WITHIN_MS = 10_000;
const LONGEST_RETRY_AFTER_MS = 3_600_000;

type Check = (value: unknown) => boolean;
type ChecksOf<Shape> = { readonly [Name in keyof Shape]?: Check };

const isText: Check = (value) => typeof value === 'string';
const isAmount: Check = (value) => typeof value === 'string' && WHOLE_NUMBER_RE.test(value);
const isTime: Check = (value) => typeof value === 'string' && !Number.isNaN(Date.parse(value));
const isCount: Check = (value) => Number.isSafeInteger(value) && Number(value) >= 0;

function isNullOr(check: Check): Check {
  return (value) => value === null || check(value);
}

function isListOf(check: Check): Check {
  return (value) => Array.isArray(value) && value.every(check);
}

function has(checks: Readonly<Record<string, Check>>): Check {
  return (value) => {
    if (typeof value !== 'object' || value === null) return false;
    const fields = value as Readonly<Record<string, unknown>>;
    return Object.entries(checks).every(([name, check]) => check(fields[name]));
  };
}

const isTransfer = has({
  network: isText,
  tx_hash: isText,
  asset: isText,
  amount: isAmount,
  from: isNullOr(isText),
  status: isText,
  match: isText,
  block_time: isTime,
} satisfies ChecksOf<Payment['transfers'][number]>);

const isSettlement = has({
  network: isText,
  tx_hash: isText,
  asset: isText,
  merchant_amount: isAmount,
  fee_amount: isAmount,
  kind: isText,
  block_time: isTime,
} satisfies ChecksOf<Payment['settlements'][number]>);

/** Everything that this page reads of a payment, because the page can be older or newer than the API. */
const isReadable = has({
  sequence: isCount,
  digest: isText,
  deposit_address: isText,
  kind: isText,
  status: isText,
  amount_status: isText,
  settlement_status: isText,
  tolerance_bps: isCount,
  received: has({ confirmed: isAmount, pending: isAmount } satisfies ChecksOf<Payment['received']>),
  destination_retired_at: isNullOr(isTime),
  redirect_url: isNullOr(isText),
  transfers: isListOf(isTransfer),
  settlements: isListOf(isSettlement),
} satisfies ChecksOf<ZkpayPayment>);

export function isPayment(body: unknown): body is ZkpayPayment {
  return isReadable(body);
}

export interface ZkpayApi {
  readonly apiBaseUrl: string;
  readonly fetchFn: typeof fetch;
}

function paymentsUrl({ apiBaseUrl }: ZkpayApi): string {
  return `${apiBaseUrl.replace(/\/+$/, '')}/v2/payments`;
}

/** The answers carry an ETag, so the browser's own cache makes every later read a conditional one. */
export async function readPayment(api: ZkpayApi, id: string, left: AbortSignal): Promise<PaymentAnswer> {
  try {
    const response = await api.fetchFn(`${paymentsUrl(api)}/${encodeURIComponent(id)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.any([left, AbortSignal.timeout(ANSWER_WITHIN_MS)]),
    });
    if (response.status === 404) return { kind: 'not_registered' };
    if (!response.ok) return { kind: 'failed', retryAfterMs: retryAfterMs(response) };
    const body: unknown = await response.json();
    return isPayment(body) ? { kind: 'payment', payment: body } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

function retryAfterMs({ headers }: Response): number | undefined {
  const header = headers.get('retry-after');
  if (header === null) return undefined;
  const ms = WHOLE_NUMBER_RE.test(header) ? Number(header) * 1_000 : Date.parse(header) - Date.now();
  return Number.isNaN(ms) ? undefined : Math.min(Math.max(ms, 0), LONGEST_RETRY_AFTER_MS);
}

export type RegisterAnswer =
  | { readonly kind: 'registered' }
  /** `reason` is what zkpay says, in English. */
  | { readonly kind: 'refused'; readonly reason: string }
  | { readonly kind: 'failed' };

export async function registerPayment(api: ZkpayApi, payment: RegisterPaymentRequest): Promise<RegisterAnswer> {
  try {
    const response = await api.fetchFn(paymentsUrl(api), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payment),
      signal: AbortSignal.timeout(ANSWER_WITHIN_MS),
    });
    if (response.ok) return { kind: 'registered' };
    const { error } = (await response.json()) as { readonly error?: { readonly message?: unknown } };
    return typeof error?.message === 'string' ? { kind: 'refused', reason: error.message } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
