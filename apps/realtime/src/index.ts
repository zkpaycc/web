import type {
  CfDurableObjectState,
  CfResponseInit,
  CfWebSocket,
  CfWebSocketPairCtor,
  CfWebSocketRequestResponsePairCtor,
  RealtimeEnv,
} from './cf-types.ts';

export type {
  CfDurableObjectNamespace,
  CfDurableObjectState,
  CfDurableObjectStub,
  CfWebSocket,
  RealtimeEnv,
} from './cf-types.ts';

const DIGEST_HEX_RE = /^[0-9a-f]{64}$/;
const WS_PATH_RE = /^\/v2\/payments\/([0-9a-f]{64})\/ws$/;
const PUBLISH_PATH_RE = /^\/internal\/publish\/([0-9a-f]{64})$/;
const MAX_PUBLISH_BODY_BYTES = 131_072; // 128 KiB
const MAX_SOCKETS_PER_CHANNEL = 1_000;

export interface RuntimeConstructors {
  readonly WebSocketPairCtor: CfWebSocketPairCtor;
  readonly WebSocketRequestResponsePairCtor?: CfWebSocketRequestResponsePairCtor;
  readonly createUpgradeResponse?: (clientSocket: CfWebSocket) => Response;
}

function getGlobalRuntimeConstructors(): RuntimeConstructors {
  const g = globalThis as unknown as {
    WebSocketPair?: CfWebSocketPairCtor;
    WebSocketRequestResponsePair?: CfWebSocketRequestResponsePairCtor;
  };
  if (g.WebSocketPair === undefined) {
    throw new Error('Cloudflare Workers WebSocketPair global is unavailable in this runtime.');
  }
  return {
    WebSocketPairCtor: g.WebSocketPair,
    ...(g.WebSocketRequestResponsePair !== undefined
      ? { WebSocketRequestResponsePairCtor: g.WebSocketRequestResponsePair }
      : {}),
  };
}

/**
 * Constant-time UTF-8 string equality check to prevent timing attacks on the internal push secret.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const aBytes = enc.encode(a);
  const bBytes = enc.encode(b);
  const maxLen = Math.max(aBytes.length, bBytes.length);
  let diff = aBytes.length ^ bBytes.length;
  for (let i = 0; i < maxLen; i += 1) {
    diff |= (aBytes[i] ?? 0) ^ (bBytes[i] ?? 0);
  }
  return diff === 0;
}

function jsonResponse(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
  });
}

/**
 * One Durable Object instance per active payment digest (`PAYMENT_CHANNEL`).
 * Uses Cloudflare WebSocket Hibernation (`acceptWebSocket` + `setWebSocketAutoResponse('ping','pong')`)
 * so idle checkout tabs consume `$0` compute RAM/CPU while waiting for on-chain payment events.
 */
export class PaymentChannelDO {
  private readonly ctx: CfDurableObjectState;
  private readonly ctors: RuntimeConstructors | undefined;

  constructor(ctx: CfDurableObjectState, _env: RealtimeEnv, ctors?: RuntimeConstructors) {
    this.ctx = ctx;
    this.ctors = ctors;

    const pairCtor =
      ctors?.WebSocketRequestResponsePairCtor ??
      (
        globalThis as unknown as {
          WebSocketRequestResponsePair?: CfWebSocketRequestResponsePairCtor;
        }
      ).WebSocketRequestResponsePair;

    if (pairCtor !== undefined) {
      // Responds to client 'ping' frames at the Cloudflare edge WITHOUT waking the hibernated DO!
      this.ctx.setWebSocketAutoResponse(new pairCtor('ping', 'pong'));
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    // 1. Internal publish broadcast from `apps/relay`
    if (request.method === 'POST' && url.pathname === '/publish') {
      const text = await request.text();
      if (new TextEncoder().encode(text).byteLength > MAX_PUBLISH_BODY_BYTES) {
        return jsonResponse({ error: 'payload_too_large' }, 413);
      }

      const sockets = this.ctx.getWebSockets();
      let delivered = 0;
      for (const ws of sockets) {
        try {
          ws.send(text);
          delivered += 1;
        } catch {
          try {
            ws.close(1011, 'send_failed');
          } catch {
            // Ignore already-closed socket
          }
        }
      }
      return jsonResponse({ delivered }, 200);
    }

    // 2. Public WebSocket upgrade for checkout clients
    const upgradeHeader = request.headers.get('upgrade');
    if (upgradeHeader === null || upgradeHeader.toLowerCase() !== 'websocket') {
      return jsonResponse({ error: 'upgrade_required' }, 426);
    }

    if (this.ctx.getWebSockets().length >= MAX_SOCKETS_PER_CHANNEL) {
      return jsonResponse({ error: 'channel_capacity_exceeded' }, 429);
    }

    const runtime = this.ctors ?? getGlobalRuntimeConstructors();
    const pair = new runtime.WebSocketPairCtor();
    const client = pair[0];
    const server = pair[1];

    const digestTag = url.searchParams.get('digest');
    this.ctx.acceptWebSocket(server, digestTag !== null && DIGEST_HEX_RE.test(digestTag) ? [digestTag] : []);

    if (runtime.createUpgradeResponse !== undefined) {
      return runtime.createUpgradeResponse(client);
    }

    const init: CfResponseInit = { status: 101, webSocket: client };
    return new Response(null, init);
  }

  webSocketMessage(): void {
    // Clients only send 'ping' (handled by auto-response at the edge without waking this DO).
  }

  webSocketClose(ws: CfWebSocket, code: number, reason: string): void {
    try {
      ws.close(code, reason);
    } catch {
      // Already closed
    }
  }

  webSocketError(ws: CfWebSocket): void {
    try {
      ws.close(1011, 'socket_error');
    } catch {
      // Already closed
    }
  }
}

/**
 * Cloudflare Worker entrypoint:
 * - `GET /healthz` -> 200 ok
 * - `GET /v2/payments/:digest/ws` -> upgrades to hibernating `PaymentChannelDO` for `:digest`
 * - `POST /internal/publish/:digest` -> authenticated fan-out from `apps/relay` to all watchers
 */
export const realtimeWorker = {
  async fetch(request: Request, env: RealtimeEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/healthz') {
      return jsonResponse({ status: 'ok', service: 'realtime' }, 200);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'GET, POST, OPTIONS',
          'access-control-allow-headers': 'Authorization, Content-Type',
        },
      });
    }

    // Public WebSocket checkout subscription
    const wsMatch = WS_PATH_RE.exec(url.pathname);
    if (wsMatch !== null) {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'method_not_allowed' }, 405);
      }
      const upgradeHeader = request.headers.get('upgrade');
      if (upgradeHeader === null || upgradeHeader.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'upgrade_required' }, 426);
      }
      const digest = wsMatch[1];
      if (digest === undefined) {
        return jsonResponse({ error: 'invalid_digest' }, 400);
      }
      const id = env.PAYMENT_CHANNEL.idFromName(digest);
      const stub = env.PAYMENT_CHANNEL.get(id);
      return stub.fetch(`https://do.internal/ws?digest=${digest}`, {
        method: 'GET',
        headers: request.headers,
      });
    }

    // Internal authenticated publish from `apps/relay`
    const pubMatch = PUBLISH_PATH_RE.exec(url.pathname);
    if (pubMatch !== null) {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'method_not_allowed' }, 405);
      }
      const expectedSecret = env.REALTIME_PUSH_SECRET;
      if (expectedSecret === undefined || expectedSecret.length === 0) {
        return jsonResponse({ error: 'realtime_secret_unconfigured' }, 503);
      }
      const authHeader = request.headers.get('authorization');
      if (authHeader === null || !authHeader.startsWith('Bearer ')) {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      const token = authHeader.slice('Bearer '.length);
      if (!timingSafeStringEqual(token, expectedSecret)) {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }

      const digest = pubMatch[1];
      if (digest === undefined) {
        return jsonResponse({ error: 'invalid_digest' }, 400);
      }
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_PUBLISH_BODY_BYTES) {
        return jsonResponse({ error: 'payload_too_large' }, 413);
      }

      const id = env.PAYMENT_CHANNEL.idFromName(digest);
      const stub = env.PAYMENT_CHANNEL.get(id);
      return stub.fetch('https://do.internal/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: rawBody,
      });
    }

    // Helpful 400 when digest path looks malformed instead of generic 404
    if (url.pathname.startsWith('/v2/payments/') || url.pathname.startsWith('/internal/publish/')) {
      return jsonResponse({ error: 'invalid_digest' }, 400);
    }

    return jsonResponse({ error: 'not_found' }, 404);
  },
};

export default realtimeWorker;
