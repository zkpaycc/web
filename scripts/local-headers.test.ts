import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { localHeaders, metaPolicy } from './local-headers.ts';

const SITE = [
  '/*',
  "  Content-Security-Policy: default-src 'self'; connect-src 'self' https:; frame-ancestors 'none'; upgrade-insecure-requests",
  '  Strict-Transport-Security: max-age=63072000',
  '  X-Frame-Options: DENY',
  '',
  '/assets/*',
  '  Cache-Control: immutable',
].join('\n');

describe('localHeaders', () => {
  it('lets a page call an API on this computer', () => {
    expect(localHeaders(SITE)['content-security-policy']).toBe(
      "default-src 'self'; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; frame-ancestors 'none'",
    );
  });

  it('asks for no https, which a local server has not', () => {
    expect(localHeaders(SITE)).not.toHaveProperty('strict-transport-security');
  });

  it('keeps the other headers of the site, and nothing that is only for some paths', () => {
    expect(localHeaders(SITE)).toEqual({
      'content-security-policy': expect.any(String) as string,
      'x-frame-options': 'DENY',
    });
  });

  it('refuses a file without headers for the whole site', () => {
    expect(() => localHeaders('/assets/*\n  Cache-Control: immutable')).toThrow('no block for /*');
  });
});

describe('the dashboard', () => {
  const read = (path: string): string =>
    readFileSync(new URL(`../apps/dashboard/${path}`, import.meta.url), 'utf8');

  it('has the policy of its headers in the page too', () => {
    expect(read('index.html')).toContain(`content="${metaPolicy(read('public/_headers'))}"`);
  });
});
