import { fileURLToPath } from 'node:url';
import { createTestHarness, type TestHarness } from 'wrangler';
import { AUDIENCE, RELAY_ACCOUNT } from './relay.ts';

export const SETTINGS_FILE = fileURLToPath(new URL('../wrangler.toml', import.meta.url));

export interface Service {
  readonly origin: string;
  readonly harness: TestHarness;
}

/** Runs the service on Cloudflare's own runtime, with the settings that it is deployed with. */
export async function startService(vars: Readonly<Record<string, string>> = {}): Promise<Service> {
  const harness = createTestHarness({ workers: [{ configPath: SETTINGS_FILE, vars }] });
  const {
    url: { origin },
  } = await harness.listen();
  return { origin, harness };
}

export function deployedWith(keysUrl: string): Record<string, string> {
  return {
    REALTIME_VERSION: 'v2.0.1',
    REALTIME_OIDC_AUDIENCE: AUDIENCE,
    REALTIME_OIDC_ALLOWED_EMAIL: RELAY_ACCOUNT,
    REALTIME_OIDC_JWKS_URL: keysUrl,
  };
}
