import { findInLines, listSources, report, type TextRule, type Violation } from './repo.ts';

const PROPERTIES: TextRule = {
  pattern:
    /(?<![\w-])(?:(?:scroll-)?(?:margin|padding)-(?:left|right)|border-(?:left|right)[a-z-]*|border-(?:top|bottom)-(?:left|right)-radius|left|right)\s*:|(?<![\w-])(?:text-align|float|clear)\s*:\s*(?:left|right)\b/g,
  message: 'write the logical property, such as margin-inline-start or text-align: start',
};

const CLASSES: TextRule = {
  pattern:
    /(?<![\w-])-?(?:(?:scroll-)?[mp][lr]-[\w[(]|(?:left|right)-(?:[\d[(]|(?:auto|full|px)\b)|(?:border-[lr]|rounded-(?:[lr]|[tb][lr])|(?:text|float|clear)-(?:left|right))\b)[^\s"'`]*/g,
  message: 'write the logical class, such as ms-4, start-0 or text-start',
};

/** Arabic reads from right to left, so a page that names a side is wrong in one of its languages. */
export function findPhysicalSides(rootDir: string): Violation[] {
  return [
    ...findInLines(rootDir, listSources(rootDir, 'css'), [PROPERTIES]),
    ...findInLines(rootDir, listSources(rootDir, 'css', 'ts', 'tsx'), [CLASSES]),
  ];
}

if (import.meta.main) report(findPhysicalSides(process.cwd()), 'no style names a left or right side');
