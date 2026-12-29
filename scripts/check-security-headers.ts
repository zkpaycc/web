import { parseCsp, parseHeadersFile, type Headers } from './headers-file.ts';
import { listFiles, readFile, report, type Violation } from './repo.ts';

const HEADERS: Headers = {
  'cross-origin-opener-policy': 'same-origin-allow-popups',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy':
    'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()',
  'referrer-policy': 'no-referrer',
  'strict-transport-security': 'max-age=63072000; includeSubDomains; preload',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
};

const PAGE_POLICY: Headers = {
  'default-src': "'self'",
  'script-src': "'self'",
  'style-src': "'self'",
  'object-src': "'none'",
  'frame-src': "'none'",
  'font-src': "'none'",
  'base-uri': "'none'",
  'form-action': "'none'",
};

/** What a browser follows only in a header, not in a page. */
const HEADER_POLICY: Headers = { ...PAGE_POLICY, 'frame-ancestors': "'none'" };

const REPLACEMENTS = ['script-src-elem', 'script-src-attr', 'style-src-elem', 'style-src-attr'];

const OWN_HOSTS: ReadonlySet<string> = new Set([
  '127.0.0.1',
  'localhost',
  'zkpay.cc',
  'pay.zkpay.cc',
  'app.zkpay.cc',
  'api.zkpay.cc',
  'rt.zkpay.cc',
]);

function problemsOfPolicy(csp: string, required: Headers): string[] {
  const directives = parseCsp(csp);
  return [
    ...Object.entries(required)
      .filter(([name, sources]) => directives.get(name) !== sources)
      .map(([name, sources]) => `"${name}" has to be "${sources}"`),
    ...REPLACEMENTS.filter((name) => directives.has(name)).map((name) => `"${name}" replaces a stricter directive`),
  ].map((problem) => `Content-Security-Policy: ${problem}`);
}

function problemsOfHeaders(headersFile: string): string[] {
  const site = parseHeadersFile(headersFile).get('/*');
  if (site === undefined) return ['has no headers for "/*"'];
  const csp = site['content-security-policy'] ?? '';
  return [
    ...Object.entries(HEADERS)
      .filter(([name, value]) => site[name] !== value)
      .map(([name, value]) => `${name} has to be "${value}"`),
    ...problemsOfPolicy(csp, HEADER_POLICY),
    ...(parseCsp(csp).has('upgrade-insecure-requests')
      ? []
      : ['Content-Security-Policy: "upgrade-insecure-requests" is missing']),
  ];
}

function foreignHosts(html: string): string[] {
  return Array.from(html.matchAll(/\/\/([^\s/?#"'<>;]+)/g), ([, host = '']) =>
    host.replace(/:(?:\d+|\*)$/, '').toLowerCase(),
  ).filter((host) => !OWN_HOSTS.has(host));
}

function problemsOfPage(html: string): string[] {
  const [, csp] = /<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i.exec(html) ?? [];
  return [
    ...(/<meta\s+name="referrer"\s+content="no-referrer"\s*\/?>/i.test(html)
      ? []
      : ['needs <meta name="referrer" content="no-referrer">']),
    ...(csp === undefined ? ['needs a Content-Security-Policy meta tag'] : problemsOfPolicy(csp, PAGE_POLICY)),
    ...(csp !== undefined && parseCsp(csp).has('frame-ancestors')
      ? ['Content-Security-Policy: a browser ignores "frame-ancestors" in a page']
      : []),
    ...foreignHosts(html).map((host) => `loads from ${host}`),
  ];
}

/** Looks at every app with a page, so a new app can't go live without its headers. */
export function findWeakPages(rootDir: string): Violation[] {
  return listFiles(rootDir, ':(glob)apps/*/index.html').flatMap((page) => {
    const headers = page.replace('index.html', 'public/_headers');
    const headerProblems =
      listFiles(rootDir, headers).length === 0 ? ['is missing'] : problemsOfHeaders(readFile(rootDir, headers));
    return [
      ...headerProblems.map((message) => ({ file: headers, message })),
      ...problemsOfPage(readFile(rootDir, page)).map((message) => ({ file: page, message })),
    ];
  });
}

if (import.meta.main) report(findWeakPages(process.cwd()), 'every app sends strict security headers');
