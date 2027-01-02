import { createRegistryClient, isServed } from '@zkpay/registry';
import { inspectPaymentId } from '@zkpay/sdk';
import { mintId } from '@zkpay/sdk/mint';
import { isHex, recoverMessageAddress } from 'viem';
import { addressOf } from '../src/accounts.ts';
import type {
  ApiKey,
  CreatedApiKey,
  Destination,
  DestinationChange,
  Merchant,
  Payment,
  PaymentEvent,
  TeamWallet,
  WebhookEndpoint,
} from '../src/api/types.ts';
import { actionText, ownerText, type Found } from './fake-texts.ts';
import { findNetwork, networkName } from '../src/payments/registry.ts';
import { ownerBlock, paymentFromId, REGISTRY } from './payments.ts';

export const API_URL = 'https://api.zkpay.test';

const SERVED_NETWORKS = createRegistryClient(REGISTRY).listNetworks({
  family: 'eip155',
  deployment: isServed,
});

interface WalletId {
  readonly family: string;
  readonly address: string;
}

export interface FakeMerchant {
  id: string;
  displayName: string;
  owner: WalletId;
  staff: TeamWallet[];
  destinations: Destination[];
  changes: DestinationChange[];
  payments: Payment[];
  apiKeys: ApiKey[];
  endpoints: WebhookEndpoint[];
  events: PaymentEvent[];
  toleranceBps: number;
}

interface Invite {
  readonly id: string;
  readonly merchant: FakeMerchant;
  readonly wallet: WalletId;
  readonly text: string;
}

interface Challenge {
  readonly action: string;
  readonly params: Body;
  readonly text: string;
}

type Body = Readonly<Record<string, unknown>>;

interface RegisterPayment {
  readonly deposit_address?: string;
  readonly kind?: string;
  readonly reference_id?: string;
}

export interface Call {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, string>>;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Body;
}

export interface Answer {
  readonly status: number;
  readonly body?: unknown;
  readonly type?: string;
}

interface Caller {
  readonly token: string;
  readonly wallet: WalletId;
}

type Route = (call: Call, id: string) => Promise<Answer> | Answer;

type Outcome = Answer | 'lost';

type Reply = (call: Call, answer: (call: Call) => Promise<Answer>) => Promise<Outcome> | Outcome;

interface PlannedReply {
  readonly method: string;
  readonly path: string;
  readonly reply: Reply;
}

class Refusal extends Error {
  readonly answer: Answer;

  constructor(status: number, code: string, message: string, param?: string) {
    super(message);
    this.answer = { status, body: { error: { code, message, param } } };
  }
}

const NOW = '2026-12-20T10:00:00Z';
const LATER = '2026-12-20T10:05:00Z';

export class FakeApi {
  readonly calls: Call[] = [];
  readonly merchants: FakeMerchant[] = [];
  readonly origin: string;
  readonly #sessions = new Map<string, WalletId>();
  readonly #challenges = new Map<string, Challenge>();
  readonly #invites = new Map<string, Invite>();
  readonly #planned: PlannedReply[] = [];
  #count = 0;

  constructor(origin: string) {
    this.origin = origin;
  }

  failNext(method: string, path: string, answer: Outcome = { status: 500 }): void {
    this.replyNext(method, path, () => answer);
  }

  replyNext(method: string, path: string, reply: Reply): void {
    this.#planned.push({ method, path, reply });
  }

  callsTo(method: string, path: string): readonly Call[] {
    return this.calls.filter((call) => call.method === method && call.path === path);
  }

  addMerchant(merchant: Pick<FakeMerchant, 'owner'> & Partial<FakeMerchant>): FakeMerchant {
    const added = {
      id: this.#newId('merchant'),
      displayName: 'Acme Goods',
      staff: [],
      destinations: [],
      changes: [],
      payments: [],
      apiKeys: [],
      endpoints: [],
      events: [],
      toleranceBps: 0,
      ...merchant,
    };
    this.merchants.push(added);
    return added;
  }

  signIn(wallet: WalletId): string {
    const token = this.#newId('token');
    this.#sessions.set(token, wallet);
    return token;
  }

  endSessions(): void {
    this.#sessions.clear();
  }

  readonly fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    init.signal?.throwIfAborted();
    if (!input.startsWith(API_URL)) throw new TypeError('Failed to fetch');
    const answer = await this.answer(callOf(input, init));
    init.signal?.throwIfAborted();
    if (answer === 'lost') throw new TypeError('Failed to fetch');
    const { status, body, type = 'application/json' } = answer;
    const content = body === undefined || typeof body === 'string' ? body : JSON.stringify(body);
    return new Response(content ?? null, { status, headers: { 'Content-Type': type } });
  };

  async answer(call: Call): Promise<Outcome> {
    this.calls.push(call);
    const index = this.#planned.findIndex(
      ({ method, path }) => method === call.method && path === call.path,
    );
    const [planned] = index < 0 ? [] : this.#planned.splice(index, 1);
    return planned === undefined
      ? this.#ownAnswer(call)
      : planned.reply(call, (changed) => this.#ownAnswer(changed));
  }

  async #ownAnswer(call: Call): Promise<Answer> {
    try {
      return await this.#route(call);
    } catch (error) {
      if (error instanceof Refusal) return error.answer;
      throw error;
    }
  }

  #route(call: Call): Promise<Answer> | Answer {
    for (const [route, handle] of Object.entries(this.#routes)) {
      const [method, pattern = ''] = route.split(' ');
      const id = new RegExp(`^${pattern.replace(':id', '([^/]+)')}$`).exec(call.path);
      if (method === call.method && id !== null) return handle(call, id[1] ?? '');
    }
    throw new Refusal(404, 'not_found', `The fake API has no ${call.method} ${call.path}`);
  }

  readonly #routes: Readonly<Record<string, Route>> = {
    'GET /v2/auth/nonce': () => ok({ nonce: this.#newId('nonce').replace('-', ''), expires_at: LATER }),
    'POST /v2/auth/session': (call) => this.#startSession(call),
    'DELETE /v2/auth/session': (call) => {
      this.#sessions.delete(this.#caller(call).token);
      return { status: 204 };
    },
    'POST /v2/auth/actions': (call) => this.#startAction(call),
    'POST /v2/merchants': (call) => {
      const { wallet } = this.#caller(call);
      const merchant = this.addMerchant({ owner: wallet, displayName: textIn(call, 'display_name') });
      return created(this.#merchantFor(merchant, wallet));
    },
    'GET /v2/merchants/me': (call) => {
      const { wallet } = this.#caller(call);
      return ok(this.#merchantFor(this.#merchantOf(call), wallet));
    },
    'POST /v2/merchants/me/onboarding': (call) => this.#onboard(call),
    'GET /v2/destinations': (call) => {
      const { status, livemode, network } = call.query;
      const rows = this.#merchantOf(call).destinations;
      return ok({
        data: rows.filter(
          (row) =>
            (status === undefined || row.status === status) &&
            (livemode === undefined || String(row.livemode) === livemode) &&
            (network === undefined || row.network === network),
        ),
      });
    },
    'POST /v2/destinations': (call) => this.#setDestination(call),
    'GET /v2/destinations/changes': (call) => {
      const { livemode, cursor, limit } = call.query;
      const rows = this.#merchantOf(call).changes.filter(
        (row) => livemode === undefined || String(row.livemode) === livemode,
      );
      return ok(pageOf(rows, { cursor, limit }));
    },
    'POST /v2/destinations/:id/retire': (call, id) => this.#retire(call, id),
    'GET /v2/payments': (call) => this.#listPayments(call),
    'POST /v2/payments': (call) => this.#registerPayment(call),
    'GET /v2/payments/:id': (call, id) => ok(this.#payment(call, id)),
    'POST /v2/payments/:id/resolution': (call, id) => this.#resolve(call, id),
    'GET /v2/exports': (call) => {
      const { livemode, created_from = '', created_to = '9' } = call.query;
      const data = this.#merchantOf(call).payments.filter(
        ({ livemode: isLive, created_at: at }) =>
          String(isLive) === livemode &&
          Date.parse(at) >= Date.parse(created_from) &&
          at < created_to,
      );
      return call.query['format'] === 'json'
        ? ok({ data })
        : { status: 200, type: 'text/csv', body: `ref\n${data.map(({ ref }) => ref).join('\n')}\n` };
    },
    'GET /v2/api-keys': (call) => ok({ data: this.#merchantOf(call).apiKeys }),
    'POST /v2/api-keys': async (call) => {
      const { params } = await this.#signedAction(call, 'api_key.create');
      return created(this.#addKey(this.#merchantOf(call), params));
    },
    'DELETE /v2/api-keys/:id': (call, id) => {
      const merchant = this.#merchantOf(call);
      merchant.apiKeys = merchant.apiKeys.map((key) =>
        key.id === id ? { ...key, revoked_at: NOW } : key,
      );
      return { status: 204 };
    },
    'GET /v2/merchants/me/wallets': (call) => ok({ data: this.#merchantOf(call).staff }),
    'POST /v2/merchants/me/wallets': (call) => this.#invite(call),
    'DELETE /v2/merchants/me/wallets/:id': async (call, id) => {
      await this.#signedAction(call, 'wallet.remove');
      const merchant = this.#merchantOf(call);
      merchant.staff = merchant.staff.filter((wallet) => wallet.id !== id);
      return { status: 204 };
    },
    'GET /v2/wallet-invites/:id': (call, id) => {
      const { merchant, text } = this.#inviteFor(call, id);
      const { id: merchantId, displayName } = merchant;
      return ok({
        id,
        merchant: { id: merchantId, display_name: displayName },
        role: 'staff',
        text,
        expires_at: LATER,
      });
    },
    'POST /v2/wallet-invites/:id/accept': (call, id) => this.#acceptInvite(call, id),
    'GET /v2/merchants/me/settings': (call) => {
      const m = this.#merchantOf(call);
      return ok({
        tolerance_bps: m.toleranceBps,
        fast_return_mode: 'off',
        fast_return_max_usd_cents: 5000,
        auto_redirect_seconds: 0,
        default_redirect_url: null,
        default_cancel_url: null,
      });
    },
    'PATCH /v2/merchants/me/settings': (call) => {
      const merchant = this.#merchantOf(call);
      if (call.body['tolerance_bps'] !== undefined) {
        merchant.toleranceBps = Number(call.body['tolerance_bps']);
      }
      return ok({
        tolerance_bps: merchant.toleranceBps,
        fast_return_mode: (call.body['fast_return_mode'] as string | undefined) ?? 'off',
        fast_return_max_usd_cents:
          call.body['fast_return_max_usd_cents'] === undefined
            ? 5000
            : Number(call.body['fast_return_max_usd_cents']),
        auto_redirect_seconds:
          call.body['auto_redirect_seconds'] === undefined
            ? 0
            : Number(call.body['auto_redirect_seconds']),
        default_redirect_url: (call.body['default_redirect_url'] as string | null | undefined) ?? null,
        default_cancel_url: (call.body['default_cancel_url'] as string | null | undefined) ?? null,
      });
    },
    'GET /v2/webhook-endpoints': (call) => ok({ data: this.#merchantOf(call).endpoints }),
    'POST /v2/webhook-endpoints': (call) => this.#addEndpoint(call),
    'POST /v2/webhook-endpoints/:id/ping': (_, id) => ({
      status: 202,
      body: { event_id: this.#newId('evt'), endpoint_id: id, status: 'pending' },
    }),
    'GET /v2/events': (call) => {
      const { endpoint, cursor } = call.query;
      const events = this.#merchantOf(call).events.filter(
        ({ deliveries }) =>
          endpoint === undefined || deliveries.some((sent) => sent.endpoint_id === endpoint),
      );
      return ok(pageOf(events, { cursor, limit: call.query['limit'] }));
    },
    'POST /v2/events/:id/resend': () => ({
      status: 202,
      body: { deliveries: [this.#newId('delivery')] },
    }),
  };

  #newId(kind: string): string {
    this.#count += 1;
    return `${kind}-${String(this.#count).padStart(8, '0')}`;
  }

  #caller({ headers }: Call): Caller {
    const token = headers['authorization']?.replace('Bearer ', '') ?? '';
    const wallet = this.#sessions.get(token);
    if (wallet === undefined) {
      throw new Refusal(
        401,
        'unauthorized',
        'This session is not valid or has expired. Sign in again.',
      );
    }
    return { token, wallet };
  }

  #merchantOf(call: Call): FakeMerchant {
    const { wallet } = this.#caller(call);
    const merchant = this.merchants.find(
      ({ owner, staff }) => isSame(owner, wallet) || staff.some((member) => isSame(member, wallet)),
    );
    if (merchant === undefined) {
      throw new Refusal(403, 'no_merchant', 'This wallet has no merchant account yet.');
    }
    return merchant;
  }

  #merchantFor({ id, displayName, owner }: FakeMerchant, wallet: WalletId): Merchant {
    return {
      id,
      display_name: displayName,
      role: isSame(owner, wallet) ? 'owner' : 'staff',
      account: `${wallet.family}:1:${wallet.address.toLowerCase()}`,
      owner_wallet: `${owner.family}:${owner.address}`,
      created_at: '2026-12-01T09:00:00Z',
    };
  }

  async #startSession({ body }: Call): Promise<Answer> {
    const message = String(body['message']);
    const address = await signerOf(message, body['signature']);
    if (address === undefined || !message.includes(address)) {
      throw new Refusal(401, 'signin_invalid', 'The signature does not match.');
    }
    const chainId = /^Chain ID: (\d+)$/m.exec(message)?.[1] ?? '';
    if (!SERVED_NETWORKS.some(({ caip2 }) => caip2 === `eip155:${chainId}`)) {
      const open = SERVED_NETWORKS.map(({ name }) => name).join(', ');
      throw new Refusal(
        401,
        'signin_chain_unsupported',
        `Chain ${chainId} is not open for sign-in. Open networks: ${open}.`,
      );
    }
    const token = this.signIn({ family: 'eip155', address });
    return ok({
      token,
      token_type: 'Bearer',
      expires_at: LATER,
      account: `eip155:1:${address.toLowerCase()}`,
      merchant: null,
    });
  }

  #startAction(call: Call): Answer {
    const merchant = this.#merchantOf(call);
    const action = String(call.body['action']);
    const params = call.body['params'] as Body;
    const nonce = this.#newNonce();
    const text = actionText(action, params, foundIn(merchant), named(merchant), this.#stamp(nonce), merchant.destinations);
    this.#challenges.set(nonce, { action, params, text });
    return ok({ nonce, text, expires_at: LATER });
  }

  #newNonce(): string {
    this.#count += 1;
    return this.#count.toString(16).padStart(96, '0');
  }

  #stamp(nonce: string): { origin: string; nonce: string; issuedAt: string } {
    return { origin: this.origin, nonce, issuedAt: NOW };
  }

  async #signedAction(call: Call, action: string): Promise<Challenge & { signature: string }> {
    const {
      action_nonce: nonce = call.headers['x-zkpay-action-nonce'] ?? '',
      action_signature: signature = call.headers['x-zkpay-action-signature'] ?? '',
    } = call.body as Readonly<Record<string, string>>;
    const challenge = this.#challenges.get(nonce);
    this.#challenges.delete(nonce);
    const { owner } = this.#merchantOf(call);
    const signer = challenge && (await signerOf(challenge.text, signature));
    if (challenge?.action !== action || signer?.toLowerCase() !== owner.address.toLowerCase()) {
      throw new Refusal(403, 'action_signature_invalid', 'The owner wallet did not sign this.');
    }
    return { ...challenge, signature };
  }

  async #onboard(call: Call): Promise<Answer> {
    const { params, text, signature } = await this.#signedAction(call, 'onboarding.setup');
    const merchant = this.#merchantOf(call);
    const chosen = params['destinations'] as { network: string; destination: string }[];
    const rows = chosen.map(({ network, destination }) => {
      const entry = findNetwork(REGISTRY, network);
      if (entry === undefined) {
        throw new Refusal(400, 'invalid_request', `Unknown network ${network}.`, 'destinations');
      }
      return this.#pin(
        merchant,
        { family: entry.family, network: entry.caip2, livemode: !entry.testnet, address: destination },
        { text, signature },
      );
    });
    const keys =
      params['create_starter_keys'] === true
        ? [
            { name: 'Starter test key', livemode: false },
            { name: 'Starter live key', livemode: true },
          ].map((key) =>
            this.#addKey(merchant, { ...key, scopes: ['payments:read', 'payments:write'] }),
          )
        : [];
    return created({
      destinations: rows.map(({ id, family, network, livemode, destination, status }) => ({
        id,
        family,
        network,
        livemode,
        destination,
        status,
      })),
      api_keys: keys,
    });
  }

  async #setDestination(call: Call): Promise<Answer> {
    const { params, text, signature } = await this.#signedAction(call, 'destination.set');
    const merchant = this.#merchantOf(call);
    const networks = [...(params['networks'] as string[])].sort((a, b) =>
      a < b ? -1 : a > b ? 1 : 0,
    );
    const address = String(params['destination']);
    const pinned = networks.map((caip2) => {
      const entry = findNetwork(REGISTRY, caip2);
      if (entry === undefined) {
        throw new Refusal(400, 'invalid_request', `Unknown network ${caip2}.`, 'networks');
      }
      const replaced = merchant.destinations.find(
        ({ network, status }) => network === entry.caip2 && status === 'active',
      );
      const row = this.#pin(
        merchant,
        { family: entry.family, network: entry.caip2, livemode: !entry.testnet, address },
        { text, signature },
        replaced,
      );
      return {
        id: row.id,
        family: row.family,
        network: row.network,
        livemode: row.livemode,
        destination: row.destination,
        status: 'active' as const,
        change_id: merchant.changes[0]?.id ?? '',
        created_at: row.created_at,
      };
    });
    return created({ data: pinned });
  }

  #pin(
    merchant: FakeMerchant,
    {
      family,
      network,
      livemode,
      address,
    }: WalletId & { readonly network: string; readonly livemode: boolean },
    proof: { text: string; signature: string },
    replaced?: Destination,
  ): Destination {
    const row: Destination = {
      id: this.#newId('destination'),
      family,
      network,
      livemode,
      destination: `${network}:${address}`,
      status: 'active',
      owner_signature: proof.signature,
      signed_text: proof.text,
      signed_by: `${merchant.owner.family}:1:${merchant.owner.address.toLowerCase()}`,
      created_at: NOW,
      updated_at: NOW,
    };
    merchant.destinations = [
      row,
      ...merchant.destinations.map((other) =>
        other.id === replaced?.id ? { ...other, status: 'replaced' } : other,
      ),
    ];
    this.#note(merchant, replaced === undefined ? 'add' : 'change', {
      family,
      network,
      livemode,
      old: replaced?.destination ?? null,
      new: row.destination,
    });
    return row;
  }

  #note(
    merchant: FakeMerchant,
    action: DestinationChange['action'],
    values: Pick<DestinationChange, 'family' | 'network' | 'livemode' | 'old' | 'new'>,
  ): void {
    const { owner } = merchant;
    merchant.changes = [
      {
        id: this.#newId('change'),
        action,
        ...values,
        signed_by: `${owner.family}:1:${owner.address.toLowerCase()}`,
        applied_at: new Date().toISOString(),
      },
      ...merchant.changes,
    ];
  }

  async #retire(call: Call, id: string): Promise<Answer> {
    await this.#signedAction(call, 'destination.retire');
    const merchant = this.#merchantOf(call);
    const row = merchant.destinations.find((destination) => destination.id === id);
    if (row === undefined) throw new Refusal(404, 'not_found', 'There is no such destination.');
    merchant.destinations = merchant.destinations.map((other) =>
      other.id === id ? { ...other, status: 'retired' } : other,
    );
    this.#note(merchant, 'retire', {
      family: row.family,
      network: row.network,
      livemode: row.livemode,
      old: row.destination,
      new: null,
    });
    const open = merchant.payments.filter(
      ({ kind, network, destination }) =>
        kind !== 'single' &&
        network === row.network &&
        addressOf(destination) === addressOf(row.destination),
    );
    return ok({
      id,
      family: row.family,
      network: row.network,
      livemode: row.livemode,
      destination: row.destination,
      status: 'retired',
      retired_at: NOW,
      change_id: merchant.changes[0]?.id ?? '',
      channel_payments: {
        total: open.length,
        data: open.map(({ id: paymentId, ref, kind, created_at: createdAt }) => ({
          id: paymentId,
          ref,
          kind,
          reference_id: null,
          created_at: createdAt,
        })),
      },
    });
  }

  #listPayments(call: Call): Answer {
    const { query } = call;
    const isWanted = (payment: Payment): boolean =>
      (query['livemode'] === undefined || String(payment.livemode) === query['livemode']) &&
      (query['status'] === undefined || payment.status === query['status']) &&
      (query['network'] === undefined || payment.network === query['network']) &&
      (query['asset'] === undefined || payment.asset === query['asset']) &&
      (query['kind'] === undefined || payment.kind === query['kind']) &&
      (query['q'] === undefined || [payment.ref, payment.id].includes(query['q'])) &&
      (query['reference_id'] === undefined ||
        payment.owner?.reference_id === query['reference_id']) &&
      (query['created_from'] === undefined || payment.created_at >= query['created_from']) &&
      (query['created_to'] === undefined || payment.created_at < query['created_to']) &&
      (query['exception'] === undefined || needsDecision(payment));
    return ok(pageOf(this.#merchantOf(call).payments.filter(isWanted), query));
  }

  async #registerPayment(call: Call): Promise<Answer> {
    const merchant = this.#merchantOf(call);
    const body = call.body as RegisterPayment & {
      readonly id?: string;
      readonly network?: string;
      readonly asset?: string;
      readonly destination?: string;
      readonly reuse_channel?: boolean;
    };
    const reuseChannel = body.reuse_channel === true;
    const rawId = body.id;
    if (reuseChannel && rawId !== undefined) {
      throw new Refusal(400, 'invalid_request', 'reuse_channel cannot go with id');
    }
    if (reuseChannel) {
      const { network, asset, kind = 'per_customer', reference_id: referenceId = null } = body;
      if (body.destination !== undefined) {
        throw new Refusal(
          409,
          'destination_managed_by_account',
          'Remove destination from the request. Authenticated calls use your active destination for this network.',
          'destination',
        );
      }
      if (network === undefined || asset === undefined || referenceId === null) {
        throw new Refusal(400, 'invalid_request', 'reuse_channel requires network, asset, and reference_id');
      }
      const active = merchant.destinations.find(
        (d) => d.status === 'active' && d.network === network,
      );
      if (active === undefined) {
        throw new Refusal(
          422,
          'destination_not_pinned',
          `You have no active destination on ${network}.`,
          'destination',
        );
      }
      const destination = addressOf(active.destination);
      const existing = merchant.payments.find(
        (p) =>
          p.kind === 'per_customer' &&
          p.network === network &&
          p.asset === asset &&
          p.destination.toLowerCase() === `${network}:${destination}`.toLowerCase() &&
          p.owner?.reference_id === referenceId,
      );
      if (existing !== undefined) return ok(existing);
      const minted = await mintId({ network, asset }, { destination, snapshot: REGISTRY });
      const payment: Payment = {
        ...paymentFromId(minted.id, destination),
        deposit_address: minted.deposit.address,
        kind,
        owner: ownerBlock({ reference_id: referenceId }),
      };
      merchant.payments = [payment, ...merchant.payments];
      return created(payment);
    }
    const id = textIn(call, 'id');
    const known = merchant.payments.find((payment) => payment.id === id);
    if (known !== undefined) return ok(known);
    const {
      deposit_address: depositAddress,
      kind = 'single',
      reference_id: referenceId = null,
    } = body;
    const inspected = await inspectPaymentId(id, { snapshot: REGISTRY });
    const payment: Payment = {
      ...paymentFromId(id, addressOf(inspected.destination)),
      deposit_address: depositAddress ?? '',
      kind,
      owner: ownerBlock({ reference_id: referenceId }),
    };
    merchant.payments = [payment, ...merchant.payments];
    return created(payment);
  }

  #payment(call: Call, id: string): Payment {
    const payment = this.#merchantOf(call).payments.find((known) => known.id === id);
    if (payment === undefined) {
      throw new Refusal(404, 'not_found', 'There is no payment with this id.');
    }
    return payment;
  }

  #resolve(call: Call, id: string): Answer {
    const payment = this.#payment(call, id);
    const merchant = this.#merchantOf(call);
    const saved: Payment = {
      ...payment,
      owner: ownerBlock({
        ...payment.owner,
        resolution: call.body['resolution'] as string | null,
      }),
    };
    merchant.payments = merchant.payments.map((other) => (other.id === id ? saved : other));
    return ok(saved);
  }

  #addKey(merchant: FakeMerchant, params: Body): CreatedApiKey {
    const isLive = params['livemode'] === true;
    const prefix = this.#newId('key');
    const key = {
      id: this.#newId('api-key'),
      name: String(params['name']),
      prefix,
      scopes: params['scopes'] as string[],
      livemode: isLive,
      created_at: NOW,
    };
    merchant.apiKeys = [{ ...key, last_used_at: null, revoked_at: null }, ...merchant.apiKeys];
    return { ...key, key: `zk_${isLive ? 'live' : 'test'}_${prefix}_secret` };
  }

  async #invite(call: Call): Promise<Answer> {
    const { params } = await this.#signedAction(call, 'wallet.link');
    const merchant = this.#merchantOf(call);
    const wallet = { family: String(params['family']), address: String(params['address']) };
    const { id } = this.addInvite(merchant, wallet);
    return created({
      id,
      ...wallet,
      role: 'staff',
      accept_url: `https://app.zkpay.cc/settings/team/accept?invite=${id}`,
      expires_at: LATER,
    });
  }

  addInvite(merchant: FakeMerchant, wallet: WalletId): Invite {
    const { owner } = merchant;
    const text = ownerText(
      'join merchant',
      [
        `Wallet: ${wallet.address} (${wallet.family})`,
        'Role: staff',
        `Invited by: ${owner.address}`,
      ],
      named(merchant),
      this.#stamp(this.#newNonce()),
    );
    const invite = { id: this.#newId('invite'), merchant, wallet, text };
    this.#invites.set(invite.id, invite);
    return invite;
  }

  #inviteFor(call: Call, id: string): Invite {
    const invite = this.#invites.get(id);
    if (invite === undefined || !isSame(invite.wallet, this.#caller(call).wallet)) {
      throw new Refusal(404, 'not_found', 'There is no open invite for this wallet.');
    }
    return invite;
  }

  async #acceptInvite(call: Call, id: string): Promise<Answer> {
    const { merchant, wallet, text } = this.#inviteFor(call, id);
    const signer = await signerOf(text, call.body['signature']);
    if (signer?.toLowerCase() !== wallet.address.toLowerCase()) {
      throw new Refusal(403, 'action_signature_invalid', 'The invited wallet did not sign this.');
    }
    const member: TeamWallet = {
      id: this.#newId('wallet'),
      ...wallet,
      role: 'staff',
      verified_chain: null,
      added_at: NOW,
    };
    merchant.staff = [...merchant.staff, member];
    this.#invites.delete(id);
    return created(member);
  }

  async #addEndpoint(call: Call): Promise<Answer> {
    const { params } = await this.#signedAction(call, 'webhook_endpoint.create');
    const endpoint = endpointWith({
      id: this.#newId('endpoint'),
      url: String(params['url']),
      status: 'verifying',
    });
    const merchant = this.#merchantOf(call);
    merchant.endpoints = [endpoint, ...merchant.endpoints];
    return { status: 202, body: endpoint };
  }
}

export function endpointWith(overrides: Partial<WebhookEndpoint> = {}): WebhookEndpoint {
  return {
    id: 'endpoint-1',
    url: 'https://shop.example/hook',
    pending_url: null,
    status: 'active',
    types: null,
    envelope_version: 2,
    failing_since: null,
    created_at: NOW,
    updated_at: NOW,
    ...overrides,
  };
}

function ok(body: unknown): Answer {
  return { status: 200, body };
}

function created(body: unknown): Answer {
  return { status: 201, body };
}

function isSame(one: WalletId, other: WalletId): boolean {
  return (
    one.family === other.family && one.address.toLowerCase() === other.address.toLowerCase()
  );
}

function needsDecision({ amount_status: amountStatus, exceptions, owner }: Payment): boolean {
  return (amountStatus === 'partial' || exceptions.length > 0) && !owner?.resolution;
}

function named({ id, displayName }: FakeMerchant): Pick<Merchant, 'id' | 'display_name'> {
  return { id, display_name: displayName };
}

function foundIn({ destinations, staff }: FakeMerchant): Found {
  return {
    destination: (reference) => {
      const row = destinations.find(({ id }) => id === reference);
      if (row === undefined) throw new Refusal(404, 'not_found', 'There is no such destination.');
      return {
        family: row.family,
        network: row.network,
        networkName: networkName(REGISTRY, row.network),
        livemode: row.livemode,
        address: addressOf(row.destination),
      };
    },
    teamWallet: (id) => {
      const wallet = staff.find((member) => member.id === id);
      if (wallet === undefined) throw new Refusal(404, 'not_found', 'There is no such wallet.');
      return wallet;
    },
  };
}

async function signerOf(message: string, signature: unknown): Promise<string | undefined> {
  if (!isHex(signature)) return undefined;
  return recoverMessageAddress({ message, signature }).catch(() => undefined);
}

function textIn({ body }: Call, name: string): string {
  const value = body[name];
  if (typeof value !== 'string' || value === '') {
    throw new Refusal(400, 'invalid_request', `${name} must not be empty.`, name);
  }
  return value;
}

function pageOf<T>(
  rows: readonly T[],
  { cursor = '0', limit = '25' }: Readonly<Record<string, string | undefined>>,
): { data: readonly T[]; next_cursor: string | null } {
  const start = Number(cursor);
  const end = start + Number(limit);
  return { data: rows.slice(start, end), next_cursor: end < rows.length ? String(end) : null };
}

function callOf(input: string, { method = 'GET', headers, body }: RequestInit): Call {
  const { pathname, searchParams } = new URL(input);
  return {
    method,
    path: decodeURIComponent(pathname),
    query: Object.fromEntries(searchParams),
    headers: Object.fromEntries(new Headers(headers)),
    body: typeof body === 'string' ? (JSON.parse(body) as Body) : {},
  };
}
