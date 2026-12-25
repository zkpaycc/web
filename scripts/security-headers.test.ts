import { describe, expect, it } from 'vitest';
import { findWeakPages } from './check-security-headers.ts';
import { readFile, type Violation } from './repo.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

const HEADERS = readFile(THIS_REPO, 'apps/dashboard/public/_headers');
const PAGE = readFile(THIS_REPO, 'apps/dashboard/index.html');

function check(change: { readonly headers?: string; readonly page?: string }): Violation[] {
  const { headers = HEADERS, page = PAGE } = change;
  return findWeakPages(
    repoWith({ 'apps/shop/public/_headers': headers, 'apps/shop/index.html': page }),
  );
}

describe('the check for security headers', () => {
  it('passes on this repo', () => {
    expect(findWeakPages(THIS_REPO)).toEqual([]);
  });

  it('passes on a new app with the same files', () => {
    expect(check({})).toEqual([]);
  });

  it('refuses a new app without headers', () => {
    expect(findWeakPages(repoWith({ 'apps/shop/index.html': PAGE }))).toEqual([
      { file: 'apps/shop/public/_headers', message: 'is missing' },
    ]);
  });

  it('refuses headers that do not cover the whole site', () => {
    expect(check({ headers: HEADERS.replace('/*', '/assets/a/*') })).toContainEqual({
      file: 'apps/shop/public/_headers',
      message: 'has no headers for "/*"',
    });
  });

  it.each([
    ["default-src 'self'", 'default-src *'],
    ["script-src 'self'", "script-src 'self' https:"],
    ["script-src 'self'", "script-src *; script-src 'self'"],
    ["style-src 'self'", "style-src 'self' 'unsafe-inline'"],
    ["object-src 'none'", "object-src 'self'"],
    ["frame-src 'none'", 'frame-src https:'],
    ["font-src 'none'", 'font-src data:'],
    ["base-uri 'none'", "base-uri 'self'"],
    ["form-action 'none'", "form-action 'self'"],
    ["frame-ancestors 'none'", "frame-ancestors 'self'"],
    ["; frame-ancestors 'none'", ''],
  ])('refuses a policy that has "%s" changed to "%s"', (from, to) => {
    const [directive, sources] = from.replace('; ', '').split(' ');

    expect(check({ headers: HEADERS.replace(from, to) })).toEqual([
      {
        file: 'apps/shop/public/_headers',
        message: `Content-Security-Policy: "${String(directive)}" has to be "${String(sources)}"`,
      },
    ]);
  });

  it.each(['script-src-elem', 'script-src-attr', 'style-src-elem', 'style-src-attr'])(
    'refuses a policy with %s, because a browser then forgets the stricter directive',
    (directive) => {
      const headers = HEADERS.replace("script-src 'self'", `script-src 'self'; ${directive} https:`);

      expect(check({ headers })).toEqual([
        {
          file: 'apps/shop/public/_headers',
          message: `Content-Security-Policy: "${directive}" replaces a stricter directive`,
        },
      ]);
    },
  );

  it('refuses a policy that lets a page load over http', () => {
    expect(check({ headers: HEADERS.replace('; upgrade-insecure-requests', '') })).toEqual([
      {
        file: 'apps/shop/public/_headers',
        message: 'Content-Security-Policy: "upgrade-insecure-requests" is missing',
      },
    ]);
  });

  it.each([
    ['X-Content-Type-Options: nosniff', 'X-Content-Type-Options: none'],
    ['Referrer-Policy: no-referrer', 'Referrer-Policy: origin'],
    ['X-Frame-Options: DENY', 'X-Frame-Options: SAMEORIGIN'],
    ['Cross-Origin-Opener-Policy: same-origin-allow-popups', ''],
    ['Cross-Origin-Resource-Policy: same-origin', 'Cross-Origin-Resource-Policy: cross-origin'],
    ['max-age=63072000', 'max-age=3600'],
    ['; includeSubDomains', ''],
    ['; preload', ''],
    ['camera=()', 'camera=*'],
    ['payment=()', 'payment=(self)'],
  ])('refuses headers that have "%s" changed to "%s"', (from, to) => {
    expect(check({ headers: HEADERS.replace(from, to) })).toEqual([
      { file: 'apps/shop/public/_headers', message: expect.any(String) as string },
    ]);
  });

  it.each([
    ['<meta name="referrer" content="no-referrer" />', '', 'needs <meta name="referrer" content="no-referrer">'],
    ["script-src 'self'", "script-src 'self' https:", 'Content-Security-Policy: "script-src" has to be "\'self\'"'],
    [
      "form-action 'none'",
      "form-action 'none'; frame-ancestors 'none'",
      'Content-Security-Policy: a browser ignores "frame-ancestors" in a page',
    ],
    ['http-equiv="Content-Security-Policy"', 'http-equiv="Other"', 'needs a Content-Security-Policy meta tag'],
    ['</head>', '<script src="https://zkpay.cc.evil.example/a.js"></script></head>', 'loads from zkpay.cc.evil.example'],
    ['</head>', '<script src="https://zkpay.cc@evil.example/a.js"></script></head>', 'loads from zkpay.cc@evil.example'],
    ['</head>', '<script src="//evil.example/a.js"></script></head>', 'loads from evil.example'],
  ])('refuses a page that has %s changed to %s', (from, to, message) => {
    expect(check({ page: PAGE.replace(from, to) })).toEqual([{ file: 'apps/shop/index.html', message }]);
  });
});
