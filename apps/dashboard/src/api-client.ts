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
  readonly display_name: string | null;
  readonly owner_wallet: string;
  readonly role: 'owner' | 'staff';
  readonly account?: string;
  readonly alert_email: string | null;
  readonly created_at: string;
}

export interface DestinationRecord {
  readonly id: string;
  readonly family: string;
  readonly destination: string;
  readonly status: 'active' | 'retired';
  readonly owner_signature?: string | null;
  readonly signed_text?: string | null;
  readonly signed_by?: string | null;
  readonly created_at: string;
  readonly updated_at: string;
}

export interface DestinationChangeRow {
  readonly id: string;
  readonly action: 'add' | 'change' | 'retire';
  readonly family: string;
  readonly old: string | null;
  readonly new: string | null;
  readonly signed_by: string;
  readonly applied_at: string;
}

export interface ApiKeyRow {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly test_mode: boolean;
  readonly scopes: readonly string[];
  readonly last_used_at?: string | null;
  readonly revoked_at: string | null;
  readonly created_at: string;
}

export interface WebhookEndpointRow {
  readonly id: string;
  readonly url: string;
  readonly pending_url?: string | null;
  readonly status: 'verifying' | 'active' | 'failing' | 'disabled';
  readonly envelope_version: number;
  readonly types: readonly string[] | null;
  readonly failing_since: string | null;
  readonly disabled_at?: string | null;
  readonly created_at: string;
  readonly updated_at?: string;
}

export interface MerchantEventRow {
  readonly id: string;
  readonly type: string;
  readonly payment: string | null;
  readonly created_at: string;
  readonly deliveries?: ReadonlyArray<{
    readonly id: string;
    readonly endpoint_id: string;
    readonly status: string;
    readonly attempt_count: number;
  }>;
}

export interface StaffWalletRow {
  readonly id: string;
  readonly family: string;
  readonly address: string;
  readonly verified_chain: string | null;
  readonly role: 'owner' | 'staff';
  readonly added_at: string;
}

export interface MerchantSettingsRecord {
  readonly tolerance_bps: number;
  readonly fiat_currency: string;
  readonly price_hold_seconds: number;
}

export interface ActionChallengeResponse {
  readonly nonce: string;
  readonly text: string;
  readonly expires_at: string;
}

export interface SolanaSignInInput {
  readonly domain: string;
  readonly address: string;
  readonly statement: string;
  readonly uri: string;
  readonly version: string;
  readonly chainId: string;
  readonly nonce: string;
  readonly issuedAt: string;
}

export interface NonceResponse {
  readonly nonce: string;
  readonly expires_at: string;
  readonly input?: SolanaSignInInput;
  readonly text?: string;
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
 * Matches the live OpenAPI 3.1.0 contract of `app/apps/api` 1-for-1.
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
    this.fetchFn =
      options.fetchFn ?? ((input, init) => globalThis.fetch(input, init));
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
  getNonce(params?: {
    readonly family?: 'eip155' | 'solana' | 'sui';
    readonly origin?: string;
    readonly address?: string;
  }): Promise<NonceResponse> {
    const qs = new URLSearchParams();
    if (params?.family !== undefined) qs.set('family', params.family);
    const resolvedOrigin =
      params?.origin ??
      (typeof window !== 'undefined' && window.location.origin.length > 0 && window.location.origin !== 'null'
        ? window.location.origin
        : undefined);
    if (resolvedOrigin !== undefined) qs.set('origin', resolvedOrigin);
    if (params?.address !== undefined) qs.set('address', params.address);
    const suffix = qs.toString();
    return this.request(`/v2/auth/nonce${suffix.length > 0 ? `?${suffix}` : ''}`);
  }

  createSession(
    body:
      | { readonly family: 'eip155'; readonly message: string; readonly signature: string }
      | {
          readonly family: 'solana';
          readonly nonce: string;
          readonly signed_message: string;
          readonly signature: string;
        }
      | { readonly family: 'sui'; readonly nonce: string; readonly signature: string },
  ): Promise<{ readonly token: string; readonly account: string; readonly expires_at: string }> {
    return this.request('/v2/auth/session', { method: 'POST', body });
  }

  logout(): Promise<void> {
    return this.request('/v2/auth/session', { method: 'DELETE' });
  }

  issueActionChallenge(
    action: string,
    params: Record<string, unknown>,
  ): Promise<ActionChallengeResponse> {
    return this.request('/v2/auth/actions', { method: 'POST', body: { action, params } });
  }

  getMerchantMe(): Promise<MerchantProfile> {
    return this.request('/v2/merchants/me');
  }

  createMerchant(body: {
    readonly display_name: string;
    readonly alert_email?: string;
  }): Promise<MerchantProfile> {
    return this.request('/v2/merchants', { method: 'POST', body });
  }

  completeOnboarding(body: {
    readonly destinations: ReadonlyArray<{ readonly family: string; readonly destination: string }>;
    readonly create_starter_keys?: boolean;
    readonly action_nonce: string;
    readonly action_signature: string;
  }): Promise<{
    readonly destinations: ReadonlyArray<{
      readonly id: string;
      readonly family: string;
      readonly caip10: string;
      readonly status: string;
    }>;
    readonly api_keys: ReadonlyArray<{
      readonly id: string;
      readonly name: string;
      readonly key: string;
      readonly prefix: string;
      readonly scopes: readonly string[];
      readonly test_mode: boolean;
    }>;
  }> {
    return this.request('/v2/merchants/me/onboarding', { method: 'POST', body });
  }

  // Destinations (`DASH-02`, `DASH-03`)
  validateDestination(body: {
    readonly destination: string;
    readonly assets: readonly string[];
  }): Promise<{
    readonly valid: boolean;
    readonly errors: ReadonlyArray<{ readonly code: string; readonly message: string }>;
    readonly warnings: ReadonlyArray<{ readonly code: string; readonly message: string }>;
    readonly payable_assets: readonly string[];
  }> {
    return this.request('/v2/destinations/validate', { method: 'POST', body });
  }

  listDestinations(status?: 'active' | 'retired'): Promise<{
    readonly data: readonly DestinationRecord[];
    readonly next_cursor: string | null;
  }> {
    const qs = status !== undefined ? `?status=${status}` : '';
    return this.request(`/v2/destinations${qs}`, { slot: 'destinations' });
  }

  setDestination(body: {
    readonly family: string;
    readonly destination: string;
    readonly replaces?: string | null;
    readonly action_nonce: string;
    readonly action_signature: string;
  }): Promise<DestinationRecord> {
    return this.request('/v2/destinations', { method: 'POST', body });
  }

  retireDestination(
    id: string,
    body: { readonly action_nonce: string; readonly action_signature: string },
  ): Promise<DestinationRecord> {
    return this.request(`/v2/destinations/${encodeURIComponent(id)}/retire`, {
      method: 'POST',
      body,
    });
  }

  listDestinationChanges(): Promise<{
    readonly data: readonly DestinationChangeRow[];
    readonly next_cursor: string | null;
  }> {
    return this.request('/v2/destinations/changes', { slot: 'dest-changes' });
  }

  // Payments, Orders, Forwards, Exports (`DASH-04`, `DASH-05`, `DASH-06`, `DASH-09`)
  listPayments(params: URLSearchParams, livemode: boolean): Promise<ListPaymentsResponse> {
    const qs = new URLSearchParams(params);
    qs.set('livemode', livemode ? 'true' : 'false');
    return this.request(`/v2/payments?${qs.toString()}`, { slot: 'payments-list' });
  }

  getPayment(id: string): Promise<Payment> {
    return this.request(`/v2/payments/${encodeURIComponent(id)}`, { slot: 'payment-detail' });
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
    id: string,
    body: {
      readonly resolution: 'marked_paid' | 'refunded' | 'ignored' | null;
      readonly refund_tx_hash?: string;
    },
  ): Promise<Payment> {
    return this.request(`/v2/payments/${encodeURIComponent(id)}/resolution`, {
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

  getMinimums(network?: string): Promise<{
    readonly data: ReadonlyArray<{
      readonly network: string;
      readonly asset: string;
      readonly sweep_threshold: string;
      readonly registry_threshold: string;
      readonly min_amount: string | null;
      readonly computed_at: string | null;
    }>;
  }> {
    const qs = network !== undefined ? `?network=${encodeURIComponent(network)}` : '';
    return this.request(`/v2/minimums${qs}`);
  }

  getQuotes(params: {
    readonly fiat: string;
    readonly amount: string;
    readonly assets: readonly string[];
  }): Promise<{
    readonly fiat: string;
    readonly amount: string;
    readonly quotes: ReadonlyArray<{
      readonly asset: string;
      readonly amount: string;
      readonly rate: string;
      readonly source: string;
      readonly expires_at: string;
    }>;
  }> {
    const qs = new URLSearchParams({
      fiat: params.fiat,
      amount: params.amount,
      assets: params.assets.join(','),
    });
    return this.request(`/v2/quotes?${qs.toString()}`);
  }

  // Webhooks, API Keys, Team, Settings (`DASH-07`, `DASH-08`, `DASH-13`)
  listWebhookEndpoints(): Promise<{
    readonly data: readonly WebhookEndpointRow[];
    readonly next_cursor: string | null;
  }> {
    return this.request('/v2/webhook-endpoints', { slot: 'webhooks' });
  }

  createWebhookEndpoint(body: {
    readonly url: string;
    readonly types?: readonly string[];
    readonly envelope_version?: number;
    readonly action_nonce: string;
    readonly action_signature: string;
  }): Promise<WebhookEndpointRow> {
    return this.request('/v2/webhook-endpoints', { method: 'POST', body });
  }

  pingWebhookEndpoint(id: string): Promise<{ readonly event_id: string; readonly endpoint_id: string; readonly status: string }> {
    return this.request(`/v2/webhook-endpoints/${encodeURIComponent(id)}/ping`, { method: 'POST' });
  }

  listEvents(paymentDigest?: string): Promise<{
    readonly data: readonly MerchantEventRow[];
    readonly next_cursor: string | null;
  }> {
    const qs = paymentDigest !== undefined ? `?payment=${encodeURIComponent(paymentDigest)}` : '';
    return this.request(`/v2/events${qs}`, { slot: 'events' });
  }

  resendEvent(eventId: string): Promise<{ readonly deliveries: readonly string[] }> {
    return this.request(`/v2/events/${encodeURIComponent(eventId)}/resend`, {
      method: 'POST',
      body: {},
    });
  }

  listApiKeys(): Promise<{
    readonly data: readonly ApiKeyRow[];
    readonly next_cursor: string | null;
  }> {
    return this.request('/v2/api-keys', { slot: 'api-keys' });
  }

  createApiKey(body: {
    readonly name: string;
    readonly test_mode: boolean;
    readonly scopes: readonly string[];
    readonly action_nonce: string;
    readonly action_signature: string;
  }): Promise<ApiKeyRow & { readonly key: string }> {
    return this.request('/v2/api-keys', { method: 'POST', body });
  }

  revokeApiKey(id: string): Promise<void> {
    return this.request(`/v2/api-keys/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  listWallets(): Promise<{
    readonly data: readonly StaffWalletRow[];
    readonly next_cursor: string | null;
  }> {
    return this.request('/v2/merchants/me/wallets', { slot: 'wallets' });
  }

  inviteStaffWallet(body: {
    readonly family: 'eip155' | 'solana' | 'sui';
    readonly address: string;
    readonly role: 'staff';
    readonly action_nonce: string;
    readonly action_signature: string;
  }): Promise<{
    readonly invite: {
      readonly id: string;
      readonly family: string;
      readonly address: string;
      readonly role: 'staff';
      readonly accept_url: string;
      readonly expires_at: string;
    };
  }> {
    return this.request('/v2/merchants/me/wallets', { method: 'POST', body });
  }

  removeStaffWallet(
    id: string,
    actionNonce: string,
    actionSignature: string,
  ): Promise<void> {
    return this.request(`/v2/merchants/me/wallets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: {
        'x-zkpay-action-nonce': actionNonce,
        'x-zkpay-action-signature': actionSignature,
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
