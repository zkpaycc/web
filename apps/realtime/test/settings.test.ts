import { describe, expect, it } from 'vitest';
import { unstable_readConfig as readSettings } from 'wrangler';
import { SETTINGS_FILE } from './service.ts';

describe('a deploy', () => {
  const settings = readSettings({ config: SETTINGS_FILE });

  it('replaces the Worker that Terraform gives rt.zkpay.cc to', () => {
    expect(settings.name).toBe('zkpay-realtime');
  });

  it('opens no other address, which the rules of our zone would not cover', () => {
    expect(settings.workers_dev).toBe(false);
    expect(settings.preview_urls).toBe(false);
  });

  it('checks tokens with the keys that Google publishes', () => {
    expect(settings.vars['REALTIME_OIDC_JWKS_URL']).toBe(
      'https://www.googleapis.com/oauth2/v3/certs',
    );
  });

  it('logs what we say, but not who visits which payment', () => {
    expect(settings.observability?.logs).toMatchObject({ enabled: true, invocation_logs: false });
  });
});
