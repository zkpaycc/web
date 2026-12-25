import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORED_DIRS = new Set(['dist', 'dist-ipfs', 'dist-mirror', 'node_modules']);

const FORBIDDEN_PATTERNS: ReadonlyArray<{ readonly hint: string; readonly re: RegExp }> = [
  { hint: 'write a comma, a new sentence or a hyphen', re: /[\u2013\u2014]/ },
  {
    hint: 'say that the contract moves the money',
    re: /\bzkpay (?:only )?(?:takes|charges|collects|forwards|sweeps|processes|settles)\b/i,
  },
  { hint: 'say "forward", "your address" or "destination"', re: /\bpayouts?\b/i },
  { hint: 'say "forward"', re: /\bSettlements?\b|[a-z,] settlements?\b/ },
  {
    hint: 'say "software" or "contracts"',
    re: /(?<!\bIs zkpay a )\bpayment (?:processor|provider|gateway|service)s?\b/i,
  },
  { hint: 'say "software for taking crypto payments"', re: /\benabl(?:es?|ing) (?:crypto )?payments\b/i },
  { hint: 'there is no such report', re: /\bformal(?:ly)? verifi/i },
  { hint: 'list what the registry has', re: /\ball (?:tokens|coins|chains|networks)\b/i },
  {
    hint: 'link the audit report on the same line',
    re: /^(?!.*(?:\]\(|href=)).*(?<!\bnot )(?<!\bnot been )\baudited\b(?!\?)/i,
  },
];

export interface WordingViolation {
  readonly file: string;
  readonly line: number;
  readonly found: string;
}

export function findWording(text: string): string[] {
  return FORBIDDEN_PATTERNS.flatMap(({ hint, re }) => {
    const match = re.exec(text);
    return match === null ? [] : [`"${match[0].trim()}": ${hint}`];
  });
}

export function scanWording(rootDir: string): WordingViolation[] {
  const files = fs.globSync(['{apps,packages}/**/*.{ts,tsx,html,md}', 'README.md'], {
    cwd: rootDir,
    exclude: (entry) => IGNORED_DIRS.has(path.basename(entry)),
  });
  return files
    .filter((file) => !/\.test\.tsx?$/.test(file))
    .sort()
    .flatMap((file) =>
      fs
        .readFileSync(path.join(rootDir, file), 'utf8')
        .split('\n')
        .flatMap((text, index) =>
          findWording(text).map((found) => ({ file, line: index + 1, found })),
        ),
    );
}

const entryArg = process.argv[1];
if (entryArg !== undefined && path.resolve(entryArg) === fileURLToPath(import.meta.url)) {
  const violations = scanWording(process.cwd());
  for (const { file, line, found } of violations) {
    console.error(`FAIL ${file}:${String(line)} ${found}`);
  }
  if (violations.length > 0) process.exitCode = 1;
  else console.log('OK: the apps, the packages and the README follow the wording rules (D-200)');
}
