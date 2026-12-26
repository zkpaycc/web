import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const IGNORED_DIRS = new Set([
  'dist',
  'dist-ipfs',
  'dist-mirror',
  'dist-with-zkpay',
  'node_modules',
  'playwright-report',
  'test-results',
]);

interface Rule {
  readonly hint: string;
  readonly pattern: RegExp;
}

const PUNCTUATION: Rule = {
  hint: 'write a comma, a new sentence, "-" or "->"',
  pattern: /[\u00b7\u2013\u2014\u2192\u2212\u2248]|&(?:mdash|middot|minus|ndash|rarr);/g,
};

/** A space in `pattern` also matches the line break and the indent where text wraps. */
function wording(hint: string, pattern: RegExp): Rule {
  return { hint, pattern: new RegExp(pattern.source.replaceAll(' ', '\\s+'), 'gi') };
}

const WORDS: readonly Rule[] = [
  wording(
    'say that the contract moves the money',
    /(?<!\bcan )\bzkpay(?:'s bot)? (?:(?:also|always|automatically|can|does not|doesn't|never|only|then|will|would) )*(?:\w+ (?:and|or) )?(?:charg|collect|deduct|forward|mov|process|settl|sweep|tak)(?:e|es|s)?\b/,
  ),
  wording('say "forward", "your address" or "destination"', /\bpayouts?\b|\bpa(?:id|ys?) out\b/),
  wording('say "forward"', /\bsettle(?:d|s|ments?)?\b/),
  wording(
    'say "software" or "contracts"',
    /\bpayments?(?: |-)(?:gateway|platform|processing|processor|provider|service)s?\b(?![^.]*\?)/,
  ),
  wording(
    'say "software for taking crypto payments"',
    /\benabl(?:es?|ing)\b.{0,30}\b(?:accept|merchants?|payments?)\b/,
  ),
  wording('there is no such report', /\bformal(?:ly)? (?:proo|prove|verif)|\bprovably\b/),
  wording(
    'name the coins and the networks',
    /\b(?:all|any|every)(?: [\w-]+)? (?:chain|coin|token)s?\b|\ball networks\b/,
  ),
  wording(
    'there is no report to link to yet',
    /(?<!(?:\bnot|\bnever|n't)(?: yet)?(?: been)? )\baudited\b(?![^.]*\?)/,
  ),
];

interface Passage {
  readonly line: number;
  readonly text: string;
}

/** The labels and sentences in code. A string like 'settled' is an API value, and those keep their names. */
function textInCode(file: string, source: string): Passage[] {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const passages: Passage[] = [];
  const visit = (node: ts.Node): void => {
    const isString = ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node);
    if (ts.isJsxText(node) || (isString && !/^[a-z0-9_.:/-]*$/.test(node.text))) {
      passages.push({
        line: tree.getLineAndCharacterOfPosition(node.getStart(tree)).line + 1,
        text: node.getText(tree).replaceAll('&apos;', "'"),
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return passages;
}

function blankOutCode(markdown: string): string {
  return markdown.replace(/```[\s\S]*?```|`[^`\n]*`/g, (code) => code.replace(/[^\n]/g, ' '));
}

export interface WordingViolation {
  readonly file: string;
  readonly line: number;
  readonly found: string;
}

export function checkText(file: string, source: string): WordingViolation[] {
  const find = ({ hint, pattern }: Rule, { line, text }: Passage): WordingViolation[] =>
    Array.from(text.matchAll(pattern), (match) => ({
      file,
      line: line + text.slice(0, match.index).split('\n').length - 1,
      found: `"${match[0].replace(/\s+/g, ' ')}": ${hint}`,
    }));

  const passages = /\.tsx?$/.test(file)
    ? textInCode(file, source)
    : [{ line: 1, text: blankOutCode(source) }];
  return [
    ...find(PUNCTUATION, { line: 1, text: source }),
    ...passages.flatMap((passage) => WORDS.flatMap((rule) => find(rule, passage))),
  ];
}

export function scanWording(rootDir: string): WordingViolation[] {
  return fs
    .globSync(['{apps,packages}/**/*.{css,html,md,ts,tsx}', '*.md'], {
      cwd: rootDir,
      exclude: (entry) => IGNORED_DIRS.has(path.basename(entry)),
    })
    .filter((file) => !/\.(?:spec|test)\.tsx?$/.test(file))
    .sort()
    .flatMap((file) => checkText(file, fs.readFileSync(path.join(rootDir, file), 'utf8')));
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
