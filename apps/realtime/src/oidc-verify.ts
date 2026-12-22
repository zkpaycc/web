const DEFAULT_GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const DEFAULT_ALLOWED_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'] as const;
const MAX_JWKS_CACHE_MS = 6 * 60 * 60 * 1_000;
const DEFAULT_JWKS_CACHE_MS = 5 * 60 * 1_000;
const CLOCK_SKEW_SEC = 60;

interface JwkRsaKey extends JsonWebKey {
  readonly kty?: string;
  readonly kid?: string;
  readonly alg?: string;
  readonly use?: string;
  readonly n?: string;
  readonly e?: string;
}

interface JwksCacheEntry {
  readonly keys: ReadonlyMap<string, CryptoKey>;
  readonly expiresAtMs: number;
}

export interface OidcVerifyOptions {
  readonly audience: string;
  readonly allowedEmail: string;
  readonly jwksUrl?: string;
  readonly allowedIssuers?: readonly string[];
  readonly fetchFn?: typeof fetch;
  readonly nowSec?: number;
}

const jwksCache = new Map<string, JwksCacheEntry>();

export function clearOidcJwksCache(): void {
  jwksCache.clear();
}

function decodeBase64UrlToBytes(segment: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(segment)) return null;
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);
  try {
    const bin = atob(padded);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

function decodeJsonSegment(segment: string): Record<string, unknown> | null {
  const bytes = decodeBase64UrlToBytes(segment);
  if (bytes === null) return null;
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseCacheMaxAgeMs(cacheControl: string | null): number {
  if (cacheControl === null) return DEFAULT_JWKS_CACHE_MS;
  const m = /(?:^|,\s*)max-age=(\d+)/i.exec(cacheControl);
  if (m?.[1] === undefined) return DEFAULT_JWKS_CACHE_MS;
  const sec = Number.parseInt(m[1], 10);
  if (!Number.isFinite(sec) || sec <= 0) return DEFAULT_JWKS_CACHE_MS;
  return Math.min(sec * 1_000, MAX_JWKS_CACHE_MS);
}

async function loadJwksKeys(
  jwksUrl: string,
  fetchFn: typeof fetch,
  forceRefresh: boolean,
  nowMs: number,
): Promise<ReadonlyMap<string, CryptoKey>> {
  const cached = jwksCache.get(jwksUrl);
  if (!forceRefresh && cached !== undefined && nowMs < cached.expiresAtMs) {
    return cached.keys;
  }

  const res = await fetchFn(jwksUrl, {
    method: 'GET',
    headers: { accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`JWKS fetch failed with HTTP ${String(res.status)}`);
  }

  const body = (await res.json()) as { readonly keys?: readonly JwkRsaKey[] };
  const keys = new Map<string, CryptoKey>();
  for (const jwk of body.keys ?? []) {
    if (jwk.kty !== 'RSA' || typeof jwk.kid !== 'string' || jwk.kid.length === 0) {
      continue;
    }
    if (typeof jwk.n !== 'string' || typeof jwk.e !== 'string') {
      continue;
    }
    const imported = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    keys.set(jwk.kid, imported);
  }

  const ttlMs = parseCacheMaxAgeMs(res.headers.get('cache-control'));
  jwksCache.set(jwksUrl, { keys, expiresAtMs: nowMs + ttlMs });
  return keys;
}

export async function verifyOidcBearerToken(
  token: string,
  options: OidcVerifyOptions,
): Promise<boolean> {
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [headerSeg, payloadSeg, sigSeg] = parts;
  if (headerSeg === undefined || payloadSeg === undefined || sigSeg === undefined) {
    return false;
  }

  const header = decodeJsonSegment(headerSeg);
  if (
    header === null ||
    header['alg'] !== 'RS256' ||
    typeof header['kid'] !== 'string' ||
    header['kid'].length === 0
  ) {
    return false;
  }

  const payload = decodeJsonSegment(payloadSeg);
  if (payload === null) return false;

  const allowedIssuers = options.allowedIssuers ?? DEFAULT_ALLOWED_ISSUERS;
  if (typeof payload['iss'] !== 'string' || !allowedIssuers.includes(payload['iss'])) {
    return false;
  }

  const aud = payload['aud'];
  const audMatches =
    aud === options.audience ||
    (Array.isArray(aud) && aud.includes(options.audience));
  if (!audMatches) return false;

  const email = payload['email'];
  if (
    typeof email !== 'string' ||
    email.toLowerCase() !== options.allowedEmail.toLowerCase() ||
    payload['email_verified'] !== true
  ) {
    return false;
  }

  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1_000);
  const exp = payload['exp'];
  const nbf = payload['nbf'];
  const iat = payload['iat'];
  if (typeof exp !== 'number' || !Number.isFinite(exp)) return false;
  if (nowSec >= exp + CLOCK_SKEW_SEC) return false;
  if (typeof nbf === 'number' && nowSec + CLOCK_SKEW_SEC < nbf) return false;
  if (typeof iat === 'number' && nowSec + CLOCK_SKEW_SEC < iat) return false;

  const sigBytes = decodeBase64UrlToBytes(sigSeg);
  if (sigBytes === null || sigBytes.byteLength === 0) return false;

  const jwksUrl = options.jwksUrl ?? DEFAULT_GOOGLE_JWKS_URL;
  const fetchFn = options.fetchFn ?? globalThis.fetch;
  const nowMs = nowSec * 1_000;

  let keys: ReadonlyMap<string, CryptoKey>;
  try {
    keys = await loadJwksKeys(jwksUrl, fetchFn, false, nowMs);
  } catch {
    return false;
  }

  const kid = header['kid'];
  let verifyKey = keys.get(kid);
  if (verifyKey === undefined) {
    try {
      keys = await loadJwksKeys(jwksUrl, fetchFn, true, nowMs);
      verifyKey = keys.get(kid);
    } catch {
      return false;
    }
  }
  if (verifyKey === undefined) return false;

  const signedData = new TextEncoder().encode(`${headerSeg}.${payloadSeg}`);
  return crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    verifyKey,
    sigBytes as BufferSource,
    signedData,
  );
}
