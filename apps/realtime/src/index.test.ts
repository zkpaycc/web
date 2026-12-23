import { beforeEach, describe, expect, it } from 'vitest';
import type {
  CfDurableObjectId,
  CfDurableObjectNamespace,
  CfDurableObjectState,
  CfDurableObjectStub,
  CfWebSocket,
  CfWebSocketPair,
  CfWebSocketRequestResponsePair,
  RealtimeEnv,
} from './cf-types.ts';
import {
  PaymentChannelDO,
  clearOidcJwksCache,
  realtimeWorker,
  type RuntimeConstructors,
} from './index.ts';

class MockWebSocket implements CfWebSocket {
  readyState = 1;
  readonly sent: string[] = [];
  closed = false;
  failOnSend = false;

  send(message: string | ArrayBuffer | ArrayBufferView): void {
    if (this.failOnSend || this.closed) {
      throw new Error('socket closed');
    }
    this.sent.push(typeof message === 'string' ? message : '[binary]');
  }

  close(): void {
    this.closed = true;
    this.readyState = 3;
  }
}

class MockPair implements CfWebSocketRequestResponsePair {
  readonly request: string;
  readonly response: string;
  constructor(request: string, response: string) {
    this.request = request;
    this.response = response;
  }
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) {
    bin += String.fromCharCode(b);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJsonBase64Url(obj: Record<string, unknown>): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(obj)));
}

async function generateRsaTestKey(kid: string): Promise<{
  readonly kid: string;
  readonly privateKey: CryptoKey;
  readonly publicJwk: Record<string, unknown>;
}> {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const jwk = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as Record<string, unknown>;
  return {
    kid,
    privateKey: pair.privateKey,
    publicJwk: { kty: 'RSA', kid, alg: 'RS256', use: 'sig', n: jwk['n'], e: jwk['e'] },
  };
}

async function signTestJwt(
  privateKey: CryptoKey,
  kid: string,
  claims: Record<string, unknown>,
): Promise<string> {
  const header = encodeJsonBase64Url({ alg: 'RS256', typ: 'JWT', kid });
  const payload = encodeJsonBase64Url(claims);
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sig = new Uint8Array(
    await crypto.subtle.sign('RSASSA-PKCS1-v1_5', privateKey, signingInput),
  );
  return `${header}.${payload}.${toBase64Url(sig)}`;
}

function createMockHarness(oidc?: {
  readonly audience: string;
  readonly allowedEmail: string;
  readonly jwksFetchFn: typeof fetch;
}): {
  readonly env: RealtimeEnv;
  readonly socketsByChannel: Map<string, MockWebSocket[]>;
  readonly autoResponses: Map<string, CfWebSocketRequestResponsePair>;
} {
  const instances = new Map<string, PaymentChannelDO>();
  const socketsByChannel = new Map<string, MockWebSocket[]>();
  const autoResponses = new Map<string, CfWebSocketRequestResponsePair>();

  const makeDo = (channelName: string): PaymentChannelDO => {
    const sockets: MockWebSocket[] = [];
    socketsByChannel.set(channelName, sockets);

    const state: CfDurableObjectState = {
      acceptWebSocket(ws: CfWebSocket): void {
        if (ws instanceof MockWebSocket) {
          sockets.push(ws);
        }
      },
      getWebSockets(): readonly CfWebSocket[] {
        return sockets.filter((s) => !s.closed);
      },
      setWebSocketAutoResponse(pair?: CfWebSocketRequestResponsePair): void {
        if (pair !== undefined) {
          autoResponses.set(channelName, pair);
        }
      },
    };

    class TestWsPair implements CfWebSocketPair {
      readonly 0: CfWebSocket;
      readonly 1: CfWebSocket;
      constructor() {
        const client = new MockWebSocket();
        const server = new MockWebSocket();
        this[0] = client;
        this[1] = server;
      }
    }

    const ctors: RuntimeConstructors = {
      WebSocketPairCtor: TestWsPair,
      WebSocketRequestResponsePairCtor: MockPair,
      createUpgradeResponse: () => new Response(null, { status: 200, headers: { 'x-upgraded': '1' } }),
    };

    const envRef: RealtimeEnv = {
      PAYMENT_CHANNEL: namespace,
      ...(oidc !== undefined
        ? {
            REALTIME_OIDC_AUDIENCE: oidc.audience,
            REALTIME_OIDC_ALLOWED_EMAIL: oidc.allowedEmail,
            jwksFetchFn: oidc.jwksFetchFn,
          }
        : {}),
    };
    return new PaymentChannelDO(state, envRef, ctors);
  };

  const namespace: CfDurableObjectNamespace = {
    idFromName(name: string): CfDurableObjectId {
      return { toString: () => name };
    },
    get(id: CfDurableObjectId): CfDurableObjectStub {
      const key = id.toString();
      let inst = instances.get(key);
      if (inst === undefined) {
        inst = makeDo(key);
        instances.set(key, inst);
      }
      const target = inst;
      return {
        fetch(input: Request | string, init?: RequestInit): Promise<Response> {
          const req = typeof input === 'string' ? new Request(input, init) : input;
          return target.fetch(req);
        },
      };
    },
  };

  const env: RealtimeEnv = {
    PAYMENT_CHANNEL: namespace,
    ...(oidc !== undefined
      ? {
          REALTIME_OIDC_AUDIENCE: oidc.audience,
          REALTIME_OIDC_ALLOWED_EMAIL: oidc.allowedEmail,
          jwksFetchFn: oidc.jwksFetchFn,
        }
      : {}),
  };

  return { env, socketsByChannel, autoResponses };
}

const SAMPLE_PAYMENT_ID =
  'zkpay1qgzszpzv0zk6cg9ltfye5mnd5v6x53h56uwf8tlqudd86676z6h4eu9k5v6e0xp08ysg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyen73l82d5sz2lpa9p6g5vdl90lfqgzznwf8qqxfzccl';
const OTHER_PAYMENT_ID =
  'zkpay1qgzszpzv0zk6cg9ltfye5mnd5v6x53h56uwf8tlqudd86676z6h4eu9k5v6e0xp08ysg7lzvfnu00myzsjahy2qzcu9dcaxmel57mudalv3vhg8aldnuyen73l82d5sz2lpa9p6g5vdl90lfqgzznwf8qqxfzcc2';
const AUDIENCE = 'https://rt.zkpay.cc';
const WORKER_EMAIL = 'zkpay-worker@example-project.iam.gserviceaccount.com';

describe('@zkpay/realtime Cloudflare Durable Objects WebSocket Hibernation (keyless OIDC)', () => {
  beforeEach(() => {
    clearOidcJwksCache();
  });

  it('serves /healthz, rejects bare digests & non-WS upgrades, and registers ping->pong hibernation auto-response', async () => {
    const key1 = await generateRsaTestKey('k1');
    const jwksFetchFn: typeof fetch = () =>
      Promise.resolve(new Response(JSON.stringify({ keys: [key1.publicJwk] }), { status: 200 }));
    const { env, autoResponses } = createMockHarness({
      audience: AUDIENCE,
      allowedEmail: WORKER_EMAIL,
      jwksFetchFn,
    });

    const health = await realtimeWorker.fetch(new Request('https://rt.zkpay.cc/healthz'), env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      status: 'ok',
      service: 'realtime',
      version: 'dev-local',
    });

    const taggedHealth = await realtimeWorker.fetch(new Request('https://rt.zkpay.cc/healthz'), {
      ...env,
      REALTIME_VERSION: 'v2.0.20261222-abcdef123456',
    });
    expect(taggedHealth.status).toBe(200);
    expect(await taggedHealth.json()).toEqual({
      status: 'ok',
      service: 'realtime',
      version: 'v2.0.20261222-abcdef123456',
    });

    const bareDigest = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${'a'.repeat(64)}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    expect(bareDigest.status).toBe(400);

    const noUpgrade = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_PAYMENT_ID}/ws`),
      env,
    );
    expect(noUpgrade.status).toBe(426);

    const upgraded = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_PAYMENT_ID}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    expect(upgraded.headers.get('x-upgraded')).toBe('1');
    expect(autoResponses.get(SAMPLE_PAYMENT_ID)?.request).toBe('ping');
    expect(autoResponses.get(SAMPLE_PAYMENT_ID)?.response).toBe('pong');
  });

  it('verifies Google OIDC RS256 JWTs, handles key rotation, enforces 128 KiB cap, and isolates payment channels', async () => {
    const key1 = await generateRsaTestKey('kid-1');
    const key2 = await generateRsaTestKey('kid-2');
    let activeKeys = [key1.publicJwk];
    let jwksFetches = 0;

    const jwksFetchFn: typeof fetch = () => {
      jwksFetches += 1;
      return Promise.resolve(
        new Response(JSON.stringify({ keys: activeKeys }), {
          status: 200,
          headers: { 'cache-control': 'public, max-age=3600' },
        }),
      );
    };

    const { env, socketsByChannel } = createMockHarness({
      audience: AUDIENCE,
      allowedEmail: WORKER_EMAIL,
      jwksFetchFn,
    });

    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_PAYMENT_ID}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_PAYMENT_ID}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${OTHER_PAYMENT_ID}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );

    const nowSec = Math.floor(Date.now() / 1_000);
    const validClaims = {
      iss: 'https://accounts.google.com',
      aud: AUDIENCE,
      email: WORKER_EMAIL,
      email_verified: true,
      iat: nowSec - 10,
      exp: nowSec + 3_600,
    };
    const validJwt = await signTestJwt(key1.privateKey, key1.kid, validClaims);
    const wrongEmailJwt = await signTestJwt(key1.privateKey, key1.kid, {
      ...validClaims,
      email: 'attacker@evil.iam.gserviceaccount.com',
    });
    const wrongAudJwt = await signTestJwt(key1.privateKey, key1.kid, {
      ...validClaims,
      aud: 'https://other.example',
    });
    const expiredJwt = await signTestJwt(key1.privateKey, key1.kid, {
      ...validClaims,
      exp: nowSec - 600,
    });

    for (const badToken of [undefined, 'not-a-jwt', wrongEmailJwt, wrongAudJwt, expiredJwt]) {
      const res = await realtimeWorker.fetch(
        new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_PAYMENT_ID}`, {
          method: 'POST',
          ...(badToken !== undefined ? { headers: { authorization: `Bearer ${badToken}` } } : {}),
          body: '{}',
        }),
        env,
      );
      expect(res.status).toBe(401);
    }

    const oversized = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_PAYMENT_ID}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${validJwt}` },
        body: 'x'.repeat(140_000),
      }),
      env,
    );
    expect(oversized.status).toBe(413);

    const sampleSockets = socketsByChannel.get(SAMPLE_PAYMENT_ID) ?? [];
    expect(sampleSockets).toHaveLength(2);
    if (sampleSockets[1] !== undefined) {
      sampleSockets[1].failOnSend = true;
    }

    const frame = JSON.stringify({ seq: 7, type: 'payment.confirmed', state_version: 2 });
    const pubRes = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_PAYMENT_ID}`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${validJwt}`,
          'content-type': 'application/json',
        },
        body: frame,
      }),
      env,
    );
    expect(pubRes.status).toBe(200);
    expect(await pubRes.json()).toEqual({ delivered: 1 });
    expect(sampleSockets[0]?.sent).toEqual([frame]);
    expect(sampleSockets[1]?.closed).toBe(true);
    expect(jwksFetches).toBe(1);

    const otherSockets = socketsByChannel.get(OTHER_PAYMENT_ID) ?? [];
    expect(otherSockets[0]?.sent).toEqual([]);

    // Rotate signing key to kid-2: unknown kid triggers automatic JWKS refetch and succeeds
    activeKeys = [key2.publicJwk];
    const rotatedJwt = await signTestJwt(key2.privateKey, key2.kid, validClaims);
    const rotatedRes = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_PAYMENT_ID}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${rotatedJwt}` },
        body: JSON.stringify({ seq: 8, type: 'payment.forwarded' }),
      }),
      env,
    );
    expect(rotatedRes.status).toBe(200);
    expect(jwksFetches).toBe(2);

    // Unconfigured OIDC -> 503 fail-closed
    const unconfigured = createMockHarness(undefined);
    const noCfgRes = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_PAYMENT_ID}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${validJwt}` },
        body: '{}',
      }),
      unconfigured.env,
    );
    expect(noCfgRes.status).toBe(503);
  });
});
