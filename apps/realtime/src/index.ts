import type {
  CfDurableObjectState,
  CfResponseInit,
  CfWebSocket,
  CfWebSocketPairCtor,
  CfWebSocketRequestResponsePairCtor,
  RealtimeEnv,
} from './cf-types.ts';
import { verifyOidcBearerToken } from './oidc-verify.ts';

export type {
  CfDurableObjectNamespace,
  CfDurableObjectState,
  CfDurableObjectStub,
  CfWebSocket,
  RealtimeEnv,
} from './cf-types.ts';
export { clearOidcJwksCache, verifyOidcBearerToken } from './oidc-verify.ts';

const PAYMENT_ID_PART = 'zkpay1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{20,512}';
const WS_PATH_RE = new RegExp(`^/v2/payments/(${PAYMENT_ID_PART})/ws$`);
const PUBLISH_PATH_RE = new RegExp(`^/internal/publish/(${PAYMENT_ID_PART})$`);
const MAX_PUBLISH_BODY_BYTES = 131_072;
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
      this.ctx.setWebSocketAutoResponse(new pairCtor('ping', 'pong'));
    }
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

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

    this.ctx.acceptWebSocket(server);

    if (runtime.createUpgradeResponse !== undefined) {
      return runtime.createUpgradeResponse(client);
    }

    const init: CfResponseInit = { status: 101, webSocket: client };
    return new Response(null, init);
  }

  webSocketMessage(): void {}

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

export const realtimeWorker = {
  async fetch(request: Request, env: RealtimeEnv): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/healthz') {
      return jsonResponse(
        {
          status: 'ok',
          service: 'realtime',
          version: env.REALTIME_VERSION ?? 'dev-local',
        },
        200,
      );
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

    const wsMatch = WS_PATH_RE.exec(url.pathname);
    if (wsMatch !== null) {
      if (request.method !== 'GET') {
        return jsonResponse({ error: 'method_not_allowed' }, 405);
      }
      const upgradeHeader = request.headers.get('upgrade');
      if (upgradeHeader === null || upgradeHeader.toLowerCase() !== 'websocket') {
        return jsonResponse({ error: 'upgrade_required' }, 426);
      }
      const paymentId = wsMatch[1];
      if (paymentId === undefined) {
        return jsonResponse({ error: 'invalid_payment_id' }, 400);
      }
      const id = env.PAYMENT_CHANNEL.idFromName(paymentId);
      const stub = env.PAYMENT_CHANNEL.get(id);
      return stub.fetch('https://do.internal/ws', {
        method: 'GET',
        headers: request.headers,
      });
    }

    const pubMatch = PUBLISH_PATH_RE.exec(url.pathname);
    if (pubMatch !== null) {
      if (request.method !== 'POST') {
        return jsonResponse({ error: 'method_not_allowed' }, 405);
      }
      const audience = env.REALTIME_OIDC_AUDIENCE?.trim();
      const allowedEmail = env.REALTIME_OIDC_ALLOWED_EMAIL?.trim();
      if (
        audience === undefined ||
        audience.length === 0 ||
        allowedEmail === undefined ||
        allowedEmail.length === 0
      ) {
        return jsonResponse({ error: 'realtime_oidc_unconfigured' }, 503);
      }
      const authHeader = request.headers.get('authorization');
      if (authHeader === null || !authHeader.startsWith('Bearer ')) {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }
      const token = authHeader.slice('Bearer '.length);
      const allowedIssuers =
        env.REALTIME_OIDC_ISSUERS !== undefined && env.REALTIME_OIDC_ISSUERS.trim().length > 0
          ? env.REALTIME_OIDC_ISSUERS.split(',')
              .map((s) => s.trim())
              .filter((s) => s.length > 0)
          : undefined;
      const valid = await verifyOidcBearerToken(token, {
        audience,
        allowedEmail,
        ...(env.REALTIME_OIDC_JWKS_URL !== undefined
          ? { jwksUrl: env.REALTIME_OIDC_JWKS_URL }
          : {}),
        ...(allowedIssuers !== undefined ? { allowedIssuers } : {}),
        ...(env.jwksFetchFn !== undefined ? { fetchFn: env.jwksFetchFn } : {}),
      });
      if (!valid) {
        return jsonResponse({ error: 'unauthorized' }, 401);
      }

      const paymentId = pubMatch[1];
      if (paymentId === undefined) {
        return jsonResponse({ error: 'invalid_payment_id' }, 400);
      }
      const rawBody = await request.text();
      if (new TextEncoder().encode(rawBody).byteLength > MAX_PUBLISH_BODY_BYTES) {
        return jsonResponse({ error: 'payload_too_large' }, 413);
      }

      const id = env.PAYMENT_CHANNEL.idFromName(paymentId);
      const stub = env.PAYMENT_CHANNEL.get(id);
      return stub.fetch('https://do.internal/publish', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: rawBody,
      });
    }

    if (url.pathname.startsWith('/v2/payments/') || url.pathname.startsWith('/internal/publish/')) {
      return jsonResponse({ error: 'invalid_payment_id' }, 400);
    }

    return jsonResponse({ error: 'not_found' }, 404);
  },
};

export default realtimeWorker;
