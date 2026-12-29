import { findInLines, listFiles, report, type TextRule, type Violation } from './repo.ts';

const HOME: TextRule = {
  pattern: /(?<![\w.-])\/(?:Users|home)\/[\w.-]+|[A-Za-z]:\\+Users\\+[\w .-]+/g,
  message: "names a folder on somebody's computer, so write a path inside the repo",
};

const BINARIES = [':!*.ico', ':!*.png'];

export function findHomePaths(rootDir: string): Violation[] {
  return findInLines(rootDir, listFiles(rootDir, '.', ...BINARIES), [HOME]);
}

if (import.meta.main) report(findHomePaths(process.cwd()), "no file names a folder on somebody's computer");
