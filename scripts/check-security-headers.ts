import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SecurityViolation {
  readonly file: string;
  readonly message: string;
}

export interface ParsedHeadersBlock {
  readonly route: string;
  readonly headers: Readonly<Record<string, string>>;
}

export function parseCloudflareHeadersFile(content: string): ParsedHeadersBlock[] {
  const blocks: ParsedHeadersBlock[] = [];
  let current: { route: string; headers: Record<string, string> } | null = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;

    if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      current = { route: trimmed, headers: {} };
      blocks.push(current);
      continue;
    }

    if (current !== null) {
      const colonIdx = trimmed.indexOf(':');
      if (colonIdx > 0) {
        const key = trimmed.slice(0, colonIdx).trim().toLowerCase();
        const val = trimmed.slice(colonIdx + 1).trim();
        current.headers[key] = val;
      }
    }
  }

  return blocks;
}

export function parseCspDirectives(csp: string): ReadonlyMap<string, readonly string[]> {
  const map = new Map<string, readonly string[]>();
  for (const part of csp.split(';')) {
    const trimmed = part.trim();
    if (trimmed.length === 0) continue;
    const tokens = trimmed.split(/\s+/);
    const directive = (tokens[0] ?? '').toLowerCase();
    if (directive.length > 0) {
      map.set(directive, tokens.slice(1));
    }
  }
  return map;
}

function validateCsp(
  file: string,
  csp: string,
  opts: { readonly isMeta: boolean },
): SecurityViolation[] {
  const violations: SecurityViolation[] = [];
  const directives = parseCspDirectives(csp);

  const checkSingle = (name: string, expected: string): void => {
    const vals = directives.get(name);
    if (vals === undefined || vals.length !== 1 || vals[0] !== expected) {
      violations.push({
        file,
        message: `CSP directive "${name}" must be "${expected}" (got ${JSON.stringify(vals ?? null)})`,
      });
    }
  };

  checkSingle('default-src', "'self'");
  checkSingle('object-src', "'none'");
  checkSingle('frame-src', "'none'");
  checkSingle('font-src', "'none'");
  checkSingle('base-uri', "'none'");
  checkSingle('form-action', "'none'");

  const scriptSrc = directives.get('script-src') ?? [];
  if (!scriptSrc.includes("'self'")) {
    violations.push({ file, message: 'CSP script-src must include \'self\'' });
  }
  for (const forbidden of ["'unsafe-inline'", "'unsafe-eval'", '*', 'http:', 'data:']) {
    if (scriptSrc.includes(forbidden)) {
      violations.push({ file, message: `CSP script-src must never allow ${forbidden}` });
    }
  }

  const styleSrc = directives.get('style-src') ?? [];
  if (!styleSrc.includes("'self'")) {
    violations.push({ file, message: 'CSP style-src must include \'self\'' });
  }
  if (styleSrc.includes("'unsafe-inline'") || styleSrc.includes('*')) {
    violations.push({ file, message: 'CSP style-src must never allow unsafe-inline or wildcard' });
  }

  if (opts.isMeta) {
    if (directives.has('frame-ancestors')) {
      violations.push({
        file,
        message: 'Meta CSP must not include frame-ancestors (enforced in HTTP _headers instead)',
      });
    }
  } else {
    checkSingle('frame-ancestors', "'none'");
    if (!directives.has('upgrade-insecure-requests')) {
      violations.push({ file, message: 'HTTP _headers CSP must include upgrade-insecure-requests' });
    }
  }

  return violations;
}

export function auditSecurityConfig(rootDir: string): SecurityViolation[] {
  const violations: SecurityViolation[] = [];
  const pagesApps = ['apps/pay', 'apps/dashboard', 'apps/docs'] as const;

  for (const appRel of pagesApps) {
    const headersRel = path.join(appRel, 'public', '_headers');
    const headersAbs = path.join(rootDir, headersRel);
    if (!fs.existsSync(headersAbs)) {
      violations.push({ file: headersRel, message: 'Missing Cloudflare Pages _headers file' });
    } else {
      const blocks = parseCloudflareHeadersFile(fs.readFileSync(headersAbs, 'utf8'));
      const rootBlock = blocks.find((b) => b.route === '/*');
      if (rootBlock === undefined) {
        violations.push({ file: headersRel, message: 'Missing root "/*" header block' });
      } else {
        const h = rootBlock.headers;
        const csp = h['content-security-policy'];
        if (csp === undefined) {
          violations.push({ file: headersRel, message: 'Missing Content-Security-Policy header' });
        } else {
          violations.push(...validateCsp(headersRel, csp, { isMeta: false }));
        }

        const hsts = h['strict-transport-security'] ?? '';
        const maxAgeMatch = /max-age=(\d+)/i.exec(hsts);
        const maxAge = maxAgeMatch !== null ? Number.parseInt(maxAgeMatch[1] ?? '0', 10) : 0;
        if (
          maxAge < 31_536_000 ||
          !/includesubdomains/i.test(hsts) ||
          !/preload/i.test(hsts)
        ) {
          violations.push({
            file: headersRel,
            message: 'Strict-Transport-Security must set max-age >= 31536000, includeSubDomains, preload',
          });
        }

        if (h['x-content-type-options'] !== 'nosniff') {
          violations.push({ file: headersRel, message: 'X-Content-Type-Options must be nosniff' });
        }
        if (h['referrer-policy'] !== 'no-referrer') {
          violations.push({ file: headersRel, message: 'Referrer-Policy must be no-referrer' });
        }
        if (h['x-frame-options'] !== 'DENY') {
          violations.push({ file: headersRel, message: 'X-Frame-Options must be DENY' });
        }
        if (h['cross-origin-opener-policy'] !== 'same-origin-allow-popups') {
          violations.push({
            file: headersRel,
            message: 'Cross-Origin-Opener-Policy must be same-origin-allow-popups',
          });
        }
        if (h['cross-origin-resource-policy'] !== 'same-origin') {
          violations.push({
            file: headersRel,
            message: 'Cross-Origin-Resource-Policy must be same-origin',
          });
        }

        const perm = h['permissions-policy'] ?? '';
        for (const feature of ['camera=()', 'microphone=()', 'geolocation=()', 'payment=()', 'usb=()']) {
          if (!perm.includes(feature)) {
            violations.push({
              file: headersRel,
              message: `Permissions-Policy missing "${feature}"`,
            });
          }
        }
      }
    }

    const htmlRel = path.join(appRel, 'index.html');
    const htmlAbs = path.join(rootDir, htmlRel);
    if (!fs.existsSync(htmlAbs)) {
      violations.push({ file: htmlRel, message: 'Missing index.html' });
    } else {
      const html = fs.readFileSync(htmlAbs, 'utf8');
      if (!/<meta\s+name="referrer"\s+content="no-referrer"\s*\/?>/i.test(html)) {
        violations.push({ file: htmlRel, message: 'index.html missing <meta name="referrer" content="no-referrer">' });
      }
      const metaCspMatch =
        /<meta[^>]+http-equiv="Content-Security-Policy"[^>]+content="([^"]+)"/i.exec(html);
      if (metaCspMatch === null || metaCspMatch[1] === undefined) {
        violations.push({ file: htmlRel, message: 'index.html missing Content-Security-Policy meta tag' });
      } else {
        violations.push(...validateCsp(htmlRel, metaCspMatch[1], { isMeta: true }));
      }
      if (/https?:\/\/(?!127\.0\.0\.1|localhost|pay\.zkpay\.cc|app\.zkpay\.cc|api\.zkpay\.cc|zkpay\.cc)/i.test(html)) {
        violations.push({ file: htmlRel, message: 'index.html must not reference third-party origins' });
      }
    }
  }

  // Verify static OG/Twitter link preview tags on apps/pay/index.html (`PAY-10`)
  const payHtmlAbs = path.join(rootDir, 'apps', 'pay', 'index.html');
  if (fs.existsSync(payHtmlAbs)) {
    const payHtml = fs.readFileSync(payHtmlAbs, 'utf8');
    for (const tag of ['property="og:title"', 'property="og:description"', 'property="og:type"', 'name="twitter:card"']) {
      if (!payHtml.includes(tag)) {
        violations.push({
          file: 'apps/pay/index.html',
          message: `Missing static link preview tag (${tag})`,
        });
      }
    }
  }

  // Verify renovate.json (`SEC-06`, `D-177`)
  const renovateRel = 'renovate.json';
  const renovateAbs = path.join(rootDir, renovateRel);
  if (!fs.existsSync(renovateAbs)) {
    violations.push({ file: renovateRel, message: 'Missing renovate.json' });
  } else {
    try {
      const cfg = JSON.parse(fs.readFileSync(renovateAbs, 'utf8')) as {
        lockFileMaintenance?: { enabled?: boolean };
        packageRules?: Array<{ matchManagers?: string[]; pinDigests?: boolean }>;
      };
      if (cfg.lockFileMaintenance?.enabled !== true) {
        violations.push({ file: renovateRel, message: 'renovate.json must enable lockFileMaintenance' });
      }
      const ghActionsRule = cfg.packageRules?.find((r) =>
        r.matchManagers?.includes('github-actions'),
      );
      if (ghActionsRule === undefined || ghActionsRule.pinDigests !== false) {
        violations.push({
          file: renovateRel,
          message: 'renovate.json must keep github-actions pinDigests: false (exact version tags only)',
        });
      }
    } catch {
      violations.push({ file: renovateRel, message: 'renovate.json is not valid JSON' });
    }
  }

  // Verify GitHub Actions workflows pin exact version tags (zero SHAs, zero :latest, zero @sha256)
  const workflowsDir = path.join(rootDir, '.github', 'workflows');
  if (fs.existsSync(workflowsDir)) {
    for (const entry of fs.readdirSync(workflowsDir)) {
      if (!entry.endsWith('.yml') && !entry.endsWith('.yaml')) continue;
      const wfRel = path.join('.github', 'workflows', entry);
      const wfContent = fs.readFileSync(path.join(workflowsDir, entry), 'utf8');
      const lines = wfContent.split(/\r?\n/);
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? '';
        const usesMatch = /^\s*-?\s*uses:\s*([^\s#]+)/.exec(line);
        if (usesMatch === null || usesMatch[1] === undefined) continue;
        const target = usesMatch[1];
        if (/@[0-9a-f]{40}\b/i.test(target) || /@sha256:/i.test(target) || /:latest\b/i.test(target)) {
          violations.push({
            file: `${wfRel}:${String(i + 1)}`,
            message: `Action "${target}" must use an exact semantic version tag (@vX.Y.Z), not a SHA or :latest`,
          });
        } else if (!/@v\d+\.\d+\.\d+$/.test(target)) {
          violations.push({
            file: `${wfRel}:${String(i + 1)}`,
            message: `Action "${target}" must be pinned to an exact @vX.Y.Z version tag`,
          });
        }
      }
      if (/(?:CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID|cloudflare\/wrangler-action)/.test(wfContent)) {
        violations.push({
          file: wfRel,
          message: 'GitHub Actions must not hold Cloudflare tokens or deploy directly; use local keyless wrangler OAuth (D-185)',
        });
      }
      if (entry.startsWith('deploy-')) {
        violations.push({
          file: wfRel,
          message: 'Cloudflare deploy workflows in GitHub Actions are forbidden; deploy locally via pnpm deploy:* (D-185)',
        });
      }
    }

    const ciPath = path.join(workflowsDir, 'ci.yml');
    if (fs.existsSync(ciPath)) {
      const ciYaml = fs.readFileSync(ciPath, 'utf8');
      if (!ciYaml.includes('pnpm audit --prod --audit-level=high')) {
        violations.push({
          file: '.github/workflows/ci.yml',
          message: 'CI workflow must run pnpm audit --prod --audit-level=high (SEC-06)',
        });
      }
    }
  }

  return violations;
}

const currentFile = fileURLToPath(import.meta.url);
const entryArg = process.argv[1];
if (entryArg !== undefined && path.resolve(entryArg) === currentFile) {
  const violations = auditSecurityConfig(process.cwd());
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`FAIL ${v.file}: ${v.message}`);
    }
    process.exitCode = 1;
  } else {
    console.log('OK: SEC-06 security headers, strict CSP, Renovate, and workflow version pins verified');
  }
}
