import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORED_DIRS = new Set(['.git', 'coverage', 'node_modules', 'playwright-report', 'test-results']);

const FORBIDDEN_PATTERNS: ReadonlyArray<{ readonly label: string; readonly re: RegExp }> = [
  { label: 'D-93 ethers import', re: /\bfrom\s+['"]ethers(?:\/[^'"]*)?['"]/ },
  { label: 'D-93 siwe package import', re: /\bfrom\s+['"]siwe['"]/ },
  { label: 'D-168 v1 scheme eip155/0', re: /\beip155\/0\b/ },
  { label: 'SEC-01 burned mnemonic env', re: /\bMNEMONIC_PHRASE\b/ },
  {
    label: 'UX-03 analytics/telemetry script',
    re: /(?:google-analytics\.com|googletagmanager\.com|posthog\.com|api\.segment\.io|mixpanel\.com|amplitude\.com|ingest\.sentry\.io|plausible\.io|static\.hotjar\.com|widget\.intercom\.io)/i,
  },
];

export interface HygieneViolation {
  readonly file: string;
  readonly line: number;
  readonly label: string;
}

export function scanWebHygiene(rootDir: string): HygieneViolation[] {
  const violations: HygieneViolation[] = [];
  const targets = [path.join(rootDir, 'packages'), path.join(rootDir, 'apps')];

  function walk(dir: string): void {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          walk(path.join(dir, entry.name));
        }
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx')) continue;
      if (!/\.(?:ts|tsx|js|mjs|html|css|json)$/.test(entry.name)) continue;

      const abs = path.join(dir, entry.name);
      const rel = path.relative(rootDir, abs);
      const lines = fs.readFileSync(abs, 'utf8').split('\n');
      for (let i = 0; i < lines.length; i += 1) {
        const line = lines[i] ?? '';
        for (const rule of FORBIDDEN_PATTERNS) {
          if (rule.re.test(line)) {
            violations.push({ file: rel, line: i + 1, label: rule.label });
          }
        }
      }
    }
  }

  for (const t of targets) walk(t);
  return violations;
}

const currentFile = fileURLToPath(import.meta.url);
const entryArg = process.argv[1];
if (entryArg !== undefined && path.resolve(entryArg) === currentFile) {
  const rootDir = process.cwd();
  const violations = scanWebHygiene(rootDir);
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`FAIL ${v.file}:${String(v.line)} (${v.label})`);
    }
    process.exitCode = 1;
  } else {
    console.log('OK: UX-03 / D-93 / D-168 web hygiene check passed (zero analytics, zero ethers, zero v1)');
  }
}
