import { describe, expect, it } from 'vitest';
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
  realtimeWorker,
  timingSafeStringEqual,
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

function createMockHarness(secret?: string): {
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
      ...(secret !== undefined ? { REALTIME_PUSH_SECRET: secret } : {}),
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
    ...(secret !== undefined ? { REALTIME_PUSH_SECRET: secret } : {}),
  };

  return { env, socketsByChannel, autoResponses };
}

const SAMPLE_DIGEST = 'a'.repeat(64);
const OTHER_DIGEST = 'b'.repeat(64);

describe('@zkpay/realtime Cloudflare Durable Objects WebSocket Hibernation', () => {
  it('verifies constant-time string comparison across equal, unequal, and differing-length secrets', () => {
    expect(timingSafeStringEqual('secret-token-123', 'secret-token-123')).toBe(true);
    expect(timingSafeStringEqual('secret-token-123', 'secret-token-124')).toBe(false);
    expect(timingSafeStringEqual('short', 'much-longer-secret')).toBe(false);
    expect(timingSafeStringEqual('', '')).toBe(true);
  });

  it('serves /healthz, rejects malformed digests & non-WS upgrades, and registers ping->pong hibernation auto-response', async () => {
    const { env, autoResponses } = createMockHarness('push-secret');

    const health = await realtimeWorker.fetch(new Request('https://rt.zkpay.cc/healthz'), env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', service: 'realtime' });

    const badDigest = await realtimeWorker.fetch(
      new Request('https://rt.zkpay.cc/v2/payments/not-a-digest/ws', {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    expect(badDigest.status).toBe(400);

    const noUpgrade = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_DIGEST}/ws`),
      env,
    );
    expect(noUpgrade.status).toBe(426);

    const upgraded = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_DIGEST}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    expect(upgraded.headers.get('x-upgraded')).toBe('1');
    expect(autoResponses.get(SAMPLE_DIGEST)?.request).toBe('ping');
    expect(autoResponses.get(SAMPLE_DIGEST)?.response).toBe('pong');
  });

  it('enforces Bearer secret auth & 128 KiB cap on /internal/publish/:digest and isolates channels per digest', async () => {
    const { env, socketsByChannel } = createMockHarness('top-secret-42');

    // Connect 2 watchers to SAMPLE_DIGEST and 1 watcher to OTHER_DIGEST
    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_DIGEST}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${SAMPLE_DIGEST}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );
    await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/v2/payments/${OTHER_DIGEST}/ws`, {
        headers: { upgrade: 'websocket' },
      }),
      env,
    );

    // Missing / wrong secret -> 401
    const unauth = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_DIGEST}`, {
        method: 'POST',
        body: '{}',
      }),
      env,
    );
    expect(unauth.status).toBe(401);

    const wrongAuth = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_DIGEST}`, {
        method: 'POST',
        headers: { authorization: 'Bearer wrong' },
        body: '{}',
      }),
      env,
    );
    expect(wrongAuth.status).toBe(401);

    // Oversized body (>128 KiB) -> 413
    const oversized = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_DIGEST}`, {
        method: 'POST',
        headers: { authorization: 'Bearer top-secret-42' },
        body: 'x'.repeat(140_000),
      }),
      env,
    );
    expect(oversized.status).toBe(413);

    // Mark second socket on SAMPLE_DIGEST broken -> must close cleanly while still delivering to socket 1
    const sampleSockets = socketsByChannel.get(SAMPLE_DIGEST) ?? [];
    expect(sampleSockets).toHaveLength(2);
    if (sampleSockets[1] !== undefined) {
      sampleSockets[1].failOnSend = true;
    }

    const frame = JSON.stringify({ seq: 7, type: 'payment.confirmed', state_version: 2 });
    const pubRes = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_DIGEST}`, {
        method: 'POST',
        headers: {
          authorization: 'Bearer top-secret-42',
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

    // OTHER_DIGEST channel receives ZERO cross-talk
    const otherSockets = socketsByChannel.get(OTHER_DIGEST) ?? [];
    expect(otherSockets[0]?.sent).toEqual([]);

    // Unconfigured secret -> 503 fail-closed
    const noSecretHarness = createMockHarness(undefined);
    const noSecRes = await realtimeWorker.fetch(
      new Request(`https://rt.zkpay.cc/internal/publish/${SAMPLE_DIGEST}`, {
        method: 'POST',
        headers: { authorization: 'Bearer anything' },
        body: '{}',
      }),
      noSecretHarness.env,
    );
    expect(noSecRes.status).toBe(503);
  });
});
