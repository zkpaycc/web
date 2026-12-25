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

function repoWith(files: Readonly<Record<string, string>>): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zkpay-security-'));
  onTestFinished(() => {
    fs.rmSync(root, { recursive: true });
  });
  for (const [file, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  return root;
}

describe('SEC-06 security headers, strict CSP and workflow pins', () => {
  it('passes full security header, CSP and GitHub Actions version-pin audit', () => {
    expect(auditSecurityConfig(ROOT)).toEqual([]);
  });

  it('finds every app with an index.html, so a new one cannot go live without headers', () => {
    const root = repoWith({ 'apps/shop/index.html': '<title>Shop</title>' });

    expect(auditSecurityConfig(root)).toContainEqual({
      file: 'apps/shop/public/_headers',
      message: 'Missing Cloudflare Pages _headers file',
    });
  });

  it.each([
    ["script-src 'self' https:", 'script-src'],
    ["script-src 'self' https://cdn.example", 'script-src'],
    ["script-src https:; script-src 'self'", 'script-src'],
    ["script-src 'self'; script-src-elem https:", 'script-src-elem'],
    ["style-src 'self' https://cdn.example", 'style-src'],
  ])('refuses the policy %s', (policy, directive) => {
    const root = repoWith({
      'apps/shop/index.html': '',
      'apps/shop/public/_headers': `/*\n  Content-Security-Policy: ${policy}`,
    });

    expect(auditSecurityConfig(root)).toContainEqual({
      file: 'apps/shop/public/_headers',
      message: expect.stringContaining(`"${directive}"`) as string,
    });
  });

  it.each([
    ['https://zkpay.cc.evil.example/a.js', 'zkpay.cc.evil.example'],
    ['https://zkpay.cc@evil.example/a.js', 'zkpay.cc@evil.example'],
    ['//evil.example/a.js', 'evil.example'],
  ])('refuses a page that loads %s', (url, host) => {
    const root = repoWith({ 'apps/shop/index.html': `<script src="${url}"></script>` });

    expect(auditSecurityConfig(root)).toContainEqual({
      file: 'apps/shop/index.html',
      message: `index.html must not reference third-party origins (${host})`,
    });
  });

  it.each([
    ['is commented out', 'ci.yml', '      # run: pnpm audit --prod --audit-level=high'],
    ['runs in no ci.yml', 'build.yml', '        run: pnpm audit --prod --audit-level=high'],
  ])('refuses a repo whose dependency audit %s', (_case, workflow, content) => {
    const root = repoWith({ [`.github/workflows/${workflow}`]: content });

    expect(auditSecurityConfig(root)).toContainEqual({
      file: '.github/workflows/ci.yml',
      message: 'CI workflow must run pnpm audit --prod --audit-level=high (SEC-06)',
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
