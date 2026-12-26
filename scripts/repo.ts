import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export interface Violation {
  readonly file: string;
  readonly line?: number;
  readonly message: string;
}

export interface TextRule {
  /** It needs the `g` flag. */
  readonly pattern: RegExp;
  readonly message: string;
}

/** The files that are in git or would be added to it. The patterns are git pathspecs, where `*` also matches `/`. */
export function listFiles(rootDir: string, ...patterns: readonly string[]): string[] {
  const listed = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--', ...patterns],
    { cwd: rootDir, encoding: 'utf8' },
  );
  return listed
    .split('\0')
    .filter((file) => file !== '' && fs.existsSync(path.join(rootDir, file)))
    .sort();
}

/** The files of the apps and packages that have one of these extensions, without the tests. */
export function listSources(rootDir: string, ...extensions: readonly string[]): string[] {
  const patterns = extensions.flatMap((extension) => [`apps/*.${extension}`, `packages/*.${extension}`]);
  return listFiles(rootDir, ...patterns).filter((file) => !/\.(?:spec|test)\.tsx?$/.test(file));
}

export function readFile(rootDir: string, file: string): string {
  return fs.readFileSync(path.join(rootDir, file), 'utf8');
}

export function findInLines(
  rootDir: string,
  files: readonly string[],
  rules: readonly TextRule[],
): Violation[] {
  return files.flatMap((file) =>
    readFile(rootDir, file)
      .split('\n')
      .flatMap((text, index) =>
        rules.flatMap(({ pattern, message }) =>
          Array.from(text.matchAll(pattern), ([found]) => ({
            file,
            line: index + 1,
            message: `"${found}": ${message}`,
          })),
        ),
      ),
  );
}

/** Prints what a check found. Anything at all fails the command. */
export function report(violations: readonly Violation[], allFine: string): void {
  for (const { file, line, message } of violations) {
    console.error(`FAIL ${file}${line === undefined ? '' : `:${String(line)}`} ${message}`);
  }
  if (violations.length > 0) process.exitCode = 1;
  else console.log(`OK: ${allFine}`);
}
