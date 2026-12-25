import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  auditSecurityConfig,
  parseCloudflareHeadersFile,
  parseCspDirectives,
} from './check-security-headers.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('SEC-06 security headers, strict CSP, Renovate, and workflow pins', () => {
  it('passes full security header, CSP, Renovate, and GitHub Actions version-pin audit', () => {
    expect(auditSecurityConfig(ROOT)).toEqual([]);
  });

  it('finds every app with an index.html, so a new one cannot go live without headers', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zkpay-headers-'));
    onTestFinished(() => {
      fs.rmSync(root, { recursive: true });
    });
    fs.mkdirSync(path.join(root, 'apps/shop'), { recursive: true });
    fs.writeFileSync(path.join(root, 'apps/shop/index.html'), '<title>Shop</title>');

    expect(auditSecurityConfig(root)).toContainEqual({
      file: 'apps/shop/public/_headers',
      message: 'Missing Cloudflare Pages _headers file',
    });
  });

  it('parses Cloudflare Pages _headers blocks and CSP directives accurately', () => {
    const blocks = parseCloudflareHeadersFile(
      [
        '/*',
        "  Content-Security-Policy: default-src 'self'; script-src 'self'; frame-ancestors 'none'",
        '  X-Content-Type-Options: nosniff',
        '',
        '/assets/*',
        '  Cache-Control: public, max-age=31536000, immutable',
      ].join('\n'),
    );
    expect(blocks).toHaveLength(2);
    const csp = blocks[0]?.headers['content-security-policy'] ?? '';
    const directives = parseCspDirectives(csp);
    expect(directives.get('script-src')).toEqual(["'self'"]);
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
  });
});
