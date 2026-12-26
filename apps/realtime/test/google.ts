import { once } from 'node:events';
import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SignJWT, exportJWK, generateKeyPair, type JWTPayload } from 'jose';

/** Stands in for Google: signs identity tokens and publishes the key to check them with. */
export interface Google {
  readonly keysUrl: string;
  readonly downloads: number;
  sign(claims: JWTPayload, header?: Readonly<Record<string, unknown>>): Promise<string>;
  changeKey(): Promise<void>;
  failWith(answer: RequestListener): void;
  recover(): void;
  stop(): Promise<void>;
}

export async function startGoogle(): Promise<Google> {
  let key = await createKey();
  let downloads = 0;
  const publishKey: RequestListener = (_request, response) => {
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify({ keys: [key.published] }));
  };
  let answer = publishKey;
  const server = createServer((request, response) => {
    downloads += 1;
    answer(request, response);
  });
  await once(server.listen(0, '127.0.0.1'), 'listening');
  const { port } = server.address() as AddressInfo;
  return {
    keysUrl: `http://127.0.0.1:${String(port)}/certs`,
    get downloads() {
      return downloads;
    },
    sign: (claims, header) =>
      new SignJWT(claims)
        .setProtectedHeader({ alg: 'RS256', kid: key.published.kid, ...header })
        .sign(key.private),
    changeKey: async () => {
      key = await createKey();
    },
    failWith: (failure) => {
      answer = failure;
    },
    recover: () => {
      answer = publishKey;
    },
    stop: async () => {
      server.closeAllConnections();
      await once(server.close(), 'close');
    },
  };
}

async function createKey() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const published = { ...(await exportJWK(publicKey)), kid: crypto.randomUUID(), use: 'sig' };
  return { private: privateKey, published };
}
