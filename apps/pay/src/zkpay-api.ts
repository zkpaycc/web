import type { Payment, RegisterPaymentRequest } from '@zkpay/sdk';

export type PaymentAnswer =
  | { readonly kind: 'payment'; readonly payment: Payment; readonly etag: string | null }
  | { readonly kind: 'not_registered' }
  | { readonly kind: 'unchanged' }
  | { readonly kind: 'failed' };

const WHOLE_NUMBER_RE = /^\d+$/;
const REGISTER_TIMEOUT_MS = 10_000;

function paymentsUrl(apiBaseUrl: string): string {
  return `${apiBaseUrl.replace(/\/+$/, '')}/v2/payments`;
}

/** This page can be older or newer than the API, so it checks what it is going to read. */
export function isPayment(body: unknown): body is Payment {
  if (typeof body !== 'object' || body === null) return false;
  const { digest, deposit_address, status, received, transfers, settlements } = body as Partial<Payment>;
  return (
    [digest, deposit_address, status].every((text) => typeof text === 'string') &&
    [received?.confirmed, received?.pending].every((sum) => sum !== undefined && WHOLE_NUMBER_RE.test(sum)) &&
    Array.isArray(transfers) &&
    Array.isArray(settlements)
  );
}

interface ReadPaymentOptions {
  readonly fetchFn: typeof fetch;
  readonly etag?: string | null;
}

export async function readPayment(
  apiBaseUrl: string,
  idOrDigest: string,
  { fetchFn, etag = null }: ReadPaymentOptions,
): Promise<PaymentAnswer> {
  try {
    const response = await fetchFn(`${paymentsUrl(apiBaseUrl)}/${encodeURIComponent(idOrDigest)}`, {
      headers: { accept: 'application/json', ...(etag === null ? {} : { 'if-none-match': etag }) },
    });
    if (response.status === 304) return { kind: 'unchanged' };
    if (response.status === 404) return { kind: 'not_registered' };
    if (!response.ok) return { kind: 'failed' };
    const body: unknown = await response.json();
    return isPayment(body) ? { kind: 'payment', payment: body, etag: response.headers.get('etag') } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}

export type RegisterAnswer =
  | { readonly kind: 'registered' }
  /** `reason` is what zkpay says, in English. */
  | { readonly kind: 'refused'; readonly reason: string }
  | { readonly kind: 'failed' };

export async function registerPayment(
  apiBaseUrl: string,
  payment: RegisterPaymentRequest,
  fetchFn: typeof fetch,
): Promise<RegisterAnswer> {
  try {
    const response = await fetchFn(paymentsUrl(apiBaseUrl), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payment),
      signal: AbortSignal.timeout(REGISTER_TIMEOUT_MS),
    });
    if (response.ok) return { kind: 'registered' };
    const { error } = (await response.json()) as { readonly error?: { readonly message?: unknown } };
    return typeof error?.message === 'string' ? { kind: 'refused', reason: error.message } : { kind: 'failed' };
  } catch {
    return { kind: 'failed' };
  }
}
