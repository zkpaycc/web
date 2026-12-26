import type { JWTPayload } from 'jose';
import type { Google } from './google.ts';

export const AUDIENCE = 'https://rt.zkpay.test';
export const RELAY_ACCOUNT = 'relay@zkpay.test';

interface Update {
  readonly origin: string;
  readonly payment: string;
  readonly body: string;
}

export async function publish(update: Update, google: Google): Promise<Response> {
  return publishAs(`Bearer ${await google.sign(relayClaims())}`, update);
}

export function publishAs(
  authorization: string | undefined,
  { origin, payment, body }: Update,
): Promise<Response> {
  return fetch(`${origin}/internal/publish/${payment}`, {
    method: 'POST',
    headers: authorization === undefined ? {} : { authorization },
    body,
  });
}

export function relayClaims(change: Readonly<Record<string, unknown>> = {}): JWTPayload {
  return {
    iss: 'https://accounts.google.com',
    aud: AUDIENCE,
    email: RELAY_ACCOUNT,
    email_verified: true,
    iat: secondsFromNow(-10),
    exp: secondsFromNow(3_600),
    ...change,
  };
}

export function secondsFromNow(seconds: number): number {
  return Math.floor(Date.now() / 1_000) + seconds;
}
