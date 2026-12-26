import { env } from 'cloudflare:workers';
import { createRemoteJWKSet, errors, jwtVerify } from 'jose';

const GOOGLE = ['https://accounts.google.com', 'accounts.google.com'];
const BEARER_TOKEN = /^Bearer ([\w.-]{1,4096})$/;
const CLOCK_SKEW_SECONDS = 60;
const KEYS_LAST_MS = 6 * 60 * 60 * 1_000;

/** jose reports a download that failed with the code of its base class. */
const KEYS_OUT_OF_REACH: readonly string[] = [
  errors.JOSEError.code,
  errors.JWKSTimeout.code,
  errors.JWKSInvalid.code,
];

const googleKeys = createRemoteJWKSet(new URL(env.REALTIME_OIDC_JWKS_URL), {
  cacheMaxAge: KEYS_LAST_MS,
});

/** Why the sender is not the service account that may publish, or nothing if it is. */
export async function findRefusal(
  authorization: string | null,
  audience: string,
  account: string,
): Promise<string | undefined> {
  const [, token] = BEARER_TOKEN.exec(authorization ?? '') ?? [];
  if (token === undefined) return 'no token';
  try {
    const { payload } = await jwtVerify(token, googleKeys, {
      issuer: GOOGLE,
      audience,
      algorithms: ['RS256'],
      requiredClaims: ['exp'],
      maxTokenAge: '1 hour',
      clockTolerance: CLOCK_SKEW_SECONDS,
    });
    if (payload['email'] !== account) return 'another account';
    return payload['email_verified'] === true ? undefined : 'an unverified address';
  } catch (error) {
    if (!(error instanceof errors.JOSEError) || KEYS_OUT_OF_REACH.includes(error.code)) throw error;
    return error.message;
  }
}
