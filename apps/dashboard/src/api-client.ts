import type {
  ForwardListResponse,
  ListPaymentsResponse,
  Order,
  OrderListResponse,
  Payment,
} from '@zkpay/sdk';

export interface DashboardSession {
  readonly token: string;
  readonly account: string;
  readonly family: 'eip155' | 'solana' | 'sui';
}

export interface MerchantProfile {
  readonly id: string;
  readonly name: string;
  readonly owner_wallet: string;
  readonly role: 'owner' | 'staff';
  readonly alert_email: string | null;
  readonly created_at: string;
}

export interface DestinationRecord {
  readonly id: string;
  readonly family: string;
  readonly caip10: string;
  readonly status: 'active' | 'retired';
  readonly effective_at: string;
  readonly retired_at: string | null;
  readonly owner_signature?: string | null;
  readonly action_message?: string | null;
  readonly owner_wallet?: string | null;
}

export interface DestinationChangeRow {
  readonly id: string;
  readonly action: 'add' | 'change' | 'retire';
  readonly family: string;
  readonly old_caip10: string | null;
  readonly new_caip10: string | null;
  readonly signed_by: string;
  readonly applied_at: string;
}

export interface ApiKeyRow {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly livemode: boolean;
  readonly scopes: readonly string[];
  readonly revoked_at: string | null;
  readonly created_at: string;
}

export interface WebhookEndpointRow {
  readonly id: string;
  readonly url: string;
  readonly status: 'verifying' | 'active' | 'failing' | 'disabled';
  readonly envelope_version: number;
  readonly types: readonly string[] | null;
  readonly failing_since: string | null;
  readonly created_at: string;
}

export interface MerchantEventRow {
  readonly id: string;
  readonly type: string;
  readonly digest: string | null;
  readonly created_at: string;
  readonly delivery_status?: string;
}

export interface StaffWalletRow {
  readonly id: string;
  readonly account: string;
  readonly role: 'owner' | 'staff';
  readonly label?: string | null;
  readonly created_at: string;
}

export interface MerchantSettingsRecord {
  readonly tolerance_bps: number;
  readonly fiat_currency: string;
  readonly price_hold_seconds: number;
  readonly accepted_assets?: readonly string[];
}

export interface ActionChallengeResponse {
  readonly action_id: string;
  readonly message: string;
  readonly expires_at: string;
}

export class DashboardApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'DashboardApiError';
    this.status = status;
    this.code = code;
  }
}

const SESSION_KEY_PREFIX = 'zkpay.dash.session.';

export function saveSessionToStorage(session: DashboardSession): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.setItem(`${SESSION_KEY_PREFIX}active`, JSON.stringify(session));
  } catch {
    // Ignore restricted storage
  }
}

export function loadSessionFromStorage(): DashboardSession | null {
  try {
    if (typeof sessionStorage === 'undefined') return null;
    const raw = sessionStorage.getItem(`${SESSION_KEY_PREFIX}active`);
    if (raw === null) return null;
    const parsed = JSON.parse(raw) as Partial<DashboardSession>;
    if (
      typeof parsed.token === 'string' &&
      typeof parsed.account === 'string' &&
      (parsed.family === 'eip155' || parsed.family === 'solana' || parsed.family === 'sui')
    ) {
      return { token: parsed.token, account: parsed.account, family: parsed.family };
    }
    return null;
  } catch {
    return null;
  }
}

export function clearSessionStorage(): void {
  try {
    if (typeof sessionStorage === 'undefined') return;
    sessionStorage.removeItem(`${SESSION_KEY_PREFIX}active`);
  } catch {
    // Ignore
  }
}

/**
 * Latest-wins abortable HTTP client for `apps/dashboard` (`DASH-01`).
 * Each named `slot` cancels any previous in-flight request before launching the next so stale
 * responses can never overwrite fresher filter/page state (code review #101).
 */
export class DashboardApiClient {
  private readonly baseUrl: string;
  private readonly fetchFn: typeof fetch;
  private token: string | null;
  private readonly controllers = new Map<string, AbortController>();

  constructor(options: {
    readonly baseUrl: string;
    readonly token?: string | null;
    readonly fetchFn?: typeof fetch;
  }) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.token = options.token ?? null;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
  }

  setToken(token: string | null): void {
    this.token = token;
  }

  abortAll(): void {
    for (const c of this.controllers.values()) c.abort();
    this.controllers.clear();
  }

  async request<T>(
    path: string,
    init: {
      readonly method?: string;
      readonly body?: unknown;
      readonly headers?: Readonly<Record<string, string>>;
      readonly slot?: string;
      readonly rawText?: boolean;
    } = {},
  ): Promise<T> {
    let signal: AbortSignal | undefined;
    let ctrl: AbortController | undefined;
    if (init.slot !== undefined) {
      this.controllers.get(init.slot)?.abort();
      ctrl = new AbortController();
      this.controllers.set(init.slot, ctrl);
      signal = ctrl.signal;
    }

    const headers: Record<string, string> = {
      accept: init.rawText === true ? 'text/csv, text/plain' : 'application/json',
      ...init.headers,
    };
    if (this.token !== null) {
      headers['authorization'] = `Bearer ${this.token}`;
    }
    let bodyStr: string | undefined;
    if (init.body !== undefined) {
      headers['content-type'] = 'application/json';
      bodyStr = JSON.stringify(init.body);
    }

    try {
      const res = await this.fetchFn(`${this.baseUrl}${path}`, {
        method: init.method ?? 'GET',
        headers,
        ...(bodyStr !== undefined ? { body: bodyStr } : {}),
        ...(signal !== undefined ? { signal } : {}),
      });

      if (res.status === 204) {
        return undefined as T;
      }
      if (!res.ok) {
        let code = `http_${String(res.status)}`;
        let msg = `Request failed (${String(res.status)})`;
        try {
          const errJson = (await res.json()) as { error?: { code?: string; message?: string } };
          if (typeof errJson.error?.code === 'string') code = errJson.error.code;
          if (typeof errJson.error?.message === 'string') msg = errJson.error.message;
        } catch {
          // Non-JSON error body
        }
        throw new DashboardApiError(res.status, code, msg);
      }

      if (init.rawText === true) {
        return (await res.text()) as T;
      }
      return (await res.json()) as T;
    } finally {
      if (init.slot !== undefined && ctrl !== undefined && this.controllers.get(init.slot) === ctrl) {
        this.controllers.delete(init.slot);
      }
    }
  }

  // Auth & Merchant
  getNonce(): Promise<{ readonly nonce: string; readonly expires_at: string }> {
    return this.request('/v2/auth/nonce');
  }

  createSession(body: {
    readonly family: 'eip155' | 'solana' | 'sui';
    readonly message: string;
    readonly signature: string;
    readonly account?: string;
  }): Promise<{ readonly token: string; readonly account: string; readonly expires_at: string }> {
    return this.request('/v2/auth/session', { method: 'POST', body });
  }

  logout(): Promise<void> {
    return this.request('/v2/auth/session', { method: 'DELETE' });
  }

  issueActionChallenge(action: string, params: Record<string, unknown>): Promise<ActionChallengeResponse> {
    return this.request('/v2/auth/actions', { method: 'POST', body: { action, params } });
  }

  getMerchantMe(): Promise<MerchantProfile> {
    return this.request('/v2/merchants/me');
  }

  createMerchant(body: {
    readonly name: string;
    readonly alert_email?: string;
  }): Promise<MerchantProfile> {
    return this.request('/v2/merchants', { method: 'POST', body });
  }

  completeOnboarding(body: {
    readonly destinations: ReadonlyArray<{ readonly family: string; readonly caip10: string }>;
    readonly generate_starter_keys?: boolean;
    readonly action_id: string;
    readonly signature: string;
  }): Promise<{
    readonly destinations: readonly DestinationRecord[];
    readonly starter_keys?: { readonly test_key: string; readonly live_key: string };
  }> {
    return this.request('/v2/merchants/me/onboarding', { method: 'POST', body });
  }

  // Destinations (`DASH-02`, `DASH-03`)
  validateDestination(body: {
    readonly family: string;
    readonly network: string;
    readonly destination: string;
  }): Promise<{ readonly ok: boolean; readonly code?: string; readonly warnings?: readonly string[] }> {
    return this.request('/v2/destinations/validate', { method: 'POST', body });
  }

  listDestinations(status?: 'active' | 'retired'): Promise<{ readonly items: readonly DestinationRecord[] }> {
    const qs = status !== undefined ? `?status=${status}` : '';
    return this.request(`/v2/destinations${qs}`, { slot: 'destinations' });
  }

  setDestination(body: {
    readonly family: string;
    readonly caip10: string;
    readonly action_id: string;
    readonly signature: string;
  }): Promise<DestinationRecord> {
    return this.request('/v2/destinations', { method: 'POST', body });
  }

  retireDestination(
    id: string,
    body: { readonly action_id: string; readonly signature: string },
  ): Promise<DestinationRecord> {
    return this.request(`/v2/destinations/${encodeURIComponent(id)}/retire`, { method: 'POST', body });
  }

  listDestinationChanges(): Promise<{ readonly items: readonly DestinationChangeRow[] }> {
    return this.request('/v2/destinations/changes', { slot: 'dest-changes' });
  }

  // Payments, Orders, Forwards, Exports (`DASH-04`, `DASH-05`, `DASH-06`, `DASH-09`)
  listPayments(params: URLSearchParams, livemode: boolean): Promise<ListPaymentsResponse> {
    const qs = new URLSearchParams(params);
    qs.set('livemode', livemode ? 'true' : 'false');
    return this.request(`/v2/payments?${qs.toString()}`, { slot: 'payments-list' });
  }

  getPayment(key: string): Promise<Payment> {
    return this.request(`/v2/payments/${encodeURIComponent(key)}`, { slot: 'payment-detail' });
  }

  registerPayment(
    body: {
      readonly id: string;
      readonly deposit_address: string;
      readonly kind?: 'single' | 'reusable' | 'per_customer';
      readonly merchant_reference?: string;
      readonly metadata?: Record<string, unknown>;
    },
    idempotencyKey: string,
  ): Promise<Payment> {
    return this.request('/v2/payments', {
      method: 'POST',
      body,
      headers: { 'idempotency-key': idempotencyKey },
    });
  }

  recordResolution(
    key: string,
    body: {
      readonly resolution: 'accepted' | 'refunded' | 'ignored' | null;
      readonly note?: string;
      readonly refund_tx_hash?: string;
    },
  ): Promise<Payment> {
    return this.request(`/v2/payments/${encodeURIComponent(key)}/resolution`, {
      method: 'POST',
      body,
    });
  }

  createOrder(body: {
    readonly payments: readonly string[];
    readonly label?: string;
    readonly merchant_reference?: string;
    readonly customer?: { readonly name?: string; readonly email?: string };
    readonly due_date?: string;
  }): Promise<Order> {
    return this.request('/v2/orders', { method: 'POST', body });
  }

  listOrders(): Promise<OrderListResponse> {
    return this.request('/v2/orders', { slot: 'orders-list' });
  }

  listForwards(params: URLSearchParams, livemode: boolean): Promise<ForwardListResponse> {
    const qs = new URLSearchParams(params);
    qs.set('livemode', livemode ? 'true' : 'false');
    return this.request(`/v2/forwards?${qs.toString()}`, { slot: 'forwards-list' });
  }

  exportForwardsCsv(livemode: boolean): Promise<string> {
    return this.request(`/v2/forwards?format=csv&livemode=${livemode ? 'true' : 'false'}`, {
      rawText: true,
    });
  }

  exportPayments(format: 'csv' | 'json', livemode: boolean): Promise<string> {
    return this.request(`/v2/exports?format=${format}&livemode=${livemode ? 'true' : 'false'}`, {
      rawText: true,
    });
  }

  getMinimums(network?: string): Promise<{ readonly items: ReadonlyArray<{ readonly network: string; readonly asset: string; readonly sweep_threshold: string }> }> {
    const qs = network !== undefined ? `?network=${encodeURIComponent(network)}` : '';
    return this.request(`/v2/minimums${qs}`);
  }

  getQuotes(params: {
    readonly fiat: string;
    readonly amount: string;
    readonly assets: readonly string[];
  }): Promise<{ readonly items: ReadonlyArray<{ readonly asset: string; readonly amount_atomic: string; readonly source: string; readonly expires_at: string }> }> {
    const qs = new URLSearchParams({
      fiat: params.fiat,
      amount: params.amount,
      assets: params.assets.join(','),
    });
    return this.request(`/v2/quotes?${qs.toString()}`);
  }

  // Webhooks, API Keys, Team, Settings (`DASH-07`, `DASH-08`, `DASH-13`)
  listWebhookEndpoints(): Promise<{ readonly items: readonly WebhookEndpointRow[] }> {
    return this.request('/v2/webhook-endpoints', { slot: 'webhooks' });
  }

  createWebhookEndpoint(body: {
    readonly url: string;
    readonly types?: readonly string[];
    readonly action_id: string;
    readonly signature: string;
  }): Promise<WebhookEndpointRow> {
    return this.request('/v2/webhook-endpoints', { method: 'POST', body });
  }

  pingWebhookEndpoint(id: string): Promise<{ readonly ok: boolean; readonly event_id: string }> {
    return this.request(`/v2/webhook-endpoints/${encodeURIComponent(id)}/ping`, { method: 'POST' });
  }

  listEvents(paymentDigest?: string): Promise<{ readonly items: readonly MerchantEventRow[] }> {
    const qs = paymentDigest !== undefined ? `?payment=${encodeURIComponent(paymentDigest)}` : '';
    return this.request(`/v2/events${qs}`, { slot: 'events' });
  }

  resendEvent(eventId: string): Promise<{ readonly ok: boolean }> {
    return this.request(`/v2/events/${encodeURIComponent(eventId)}/resend`, { method: 'POST' });
  }

  listApiKeys(): Promise<{ readonly items: readonly ApiKeyRow[] }> {
    return this.request('/v2/api-keys', { slot: 'api-keys' });
  }

  createApiKey(body: {
    readonly name: string;
    readonly livemode: boolean;
    readonly scopes: readonly string[];
    readonly action_id: string;
    readonly signature: string;
  }): Promise<ApiKeyRow & { readonly key: string }> {
    return this.request('/v2/api-keys', { method: 'POST', body });
  }

  revokeApiKey(id: string): Promise<void> {
    return this.request(`/v2/api-keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listWallets(): Promise<{ readonly items: readonly StaffWalletRow[] }> {
    return this.request('/v2/merchants/me/wallets', { slot: 'wallets' });
  }

  inviteStaffWallet(body: {
    readonly account: string;
    readonly label?: string;
    readonly action_id: string;
    readonly signature: string;
  }): Promise<{ readonly invite_id: string; readonly expires_at: string }> {
    return this.request('/v2/merchants/me/wallets', { method: 'POST', body });
  }

  removeStaffWallet(
    id: string,
    actionId: string,
    signature: string,
  ): Promise<void> {
    return this.request(`/v2/merchants/me/wallets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'x-zkpay-action-id': actionId,
        'x-zkpay-action-signature': signature,
      },
    });
  }

  getSettings(): Promise<MerchantSettingsRecord> {
    return this.request('/v2/merchant/settings');
  }

  patchSettings(body: Partial<MerchantSettingsRecord>): Promise<MerchantSettingsRecord> {
    return this.request('/v2/merchant/settings', { method: 'PATCH', body });
  }
}
