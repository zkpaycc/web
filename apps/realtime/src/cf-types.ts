/**
 * Minimal, strict type declarations for the Cloudflare Workers & Durable Objects
 * WebSocket Hibernation runtime API (keeps `@zkpay/realtime` zero-dependency and strictly typed).
 */

export interface CfWebSocket {
  send(message: string | ArrayBuffer | ArrayBufferView): void;
  close(code?: number, reason?: string): void;
  readonly readyState: number;
}

export interface CfWebSocketRequestResponsePair {
  readonly request: string;
  readonly response: string;
}

export interface CfWebSocketRequestResponsePairCtor {
  new (request: string, response: string): CfWebSocketRequestResponsePair;
}

export interface CfWebSocketPair {
  readonly 0: CfWebSocket;
  readonly 1: CfWebSocket;
}

export interface CfWebSocketPairCtor {
  new (): CfWebSocketPair;
}

export interface CfResponseInit extends ResponseInit {
  readonly webSocket?: CfWebSocket;
}

export interface CfDurableObjectId {
  toString(): string;
}

export interface CfDurableObjectStub {
  fetch(input: Request | string, init?: RequestInit): Promise<Response>;
}

export interface CfDurableObjectNamespace {
  idFromName(name: string): CfDurableObjectId;
  get(id: CfDurableObjectId): CfDurableObjectStub;
}

export interface CfDurableObjectState {
  acceptWebSocket(ws: CfWebSocket, tags?: readonly string[]): void;
  getWebSockets(tag?: string): readonly CfWebSocket[];
  setWebSocketAutoResponse(pair?: CfWebSocketRequestResponsePair): void;
}

export interface RealtimeEnv {
  readonly PAYMENT_CHANNEL: CfDurableObjectNamespace;
  /** Shared bearer secret verified in constant time on `POST /internal/publish/:digest`. */
  readonly REALTIME_PUSH_SECRET?: string;
}
