import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORED_DIRS = new Set([
  '.git',
  'build',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
]);

// Physical directional Tailwind classes forbidden in favor of logical ms-/me-/ps-/pe-/start-/end-/text-start/text-end
const PHYSICAL_CLASS_RE =
  /(?:^|[\s"'`])(?:[a-z0-9-]+:)*(?:ml|mr|pl|pr|left|right)-[a-z0-9[\]./]+|(?:^|[\s"'`])(?:[a-z0-9-]+:)*text-(?:left|right)(?=$|[\s"'`])/g;

// Physical directional CSS properties forbidden in favor of margin-inline-*, padding-inline-*, border-inline-*, text-align: start|end
const PHYSICAL_CSS_RE =
  /\b(?:margin-left|margin-right|padding-left|padding-right|border-left|border-right)\s*:|text-align\s*:\s*(?:left|right)\b/g;

export interface LogicalViolation {
  readonly file: string;
  readonly line: number;
  readonly match: string;
}

export function scanLogicalViolations(rootDir: string): LogicalViolation[] {
  const violations: LogicalViolation[] = [];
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

      const abs = path.join(dir, entry.name);
      const rel = path.relative(rootDir, abs);

      if (entry.name.endsWith('.css')) {
        const lines = fs.readFileSync(abs, 'utf8').split('\n');
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i] ?? '';
          for (const m of line.matchAll(PHYSICAL_CSS_RE)) {
            violations.push({ file: rel, line: i + 1, match: m[0].trim() });
          }
        }
      } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
        const lines = fs.readFileSync(abs, 'utf8').split('\n');
        for (let i = 0; i < lines.length; i += 1) {
          const line = lines[i] ?? '';
          if (!line.includes('className')) continue;
          for (const m of line.matchAll(PHYSICAL_CLASS_RE)) {
            violations.push({ file: rel, line: i + 1, match: m[0].trim() });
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
  const violations = scanLogicalViolations(rootDir);
  if (violations.length > 0) {
    for (const v of violations) {
      console.error(`FAIL ${v.file}:${String(v.line)} physical directional token "${v.match}"`);
    }
    process.exitCode = 1;
  } else {
    console.log('OK: DS-03 logical CSS/RTL check passed (zero physical directional tokens)');
  }
}
