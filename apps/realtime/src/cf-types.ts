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
  readonly REALTIME_VERSION?: string;
  readonly REALTIME_OIDC_AUDIENCE?: string;
  readonly REALTIME_OIDC_ALLOWED_EMAIL?: string;
  readonly REALTIME_OIDC_JWKS_URL?: string;
  readonly REALTIME_OIDC_ISSUERS?: string;
  readonly jwksFetchFn?: typeof fetch;
}
