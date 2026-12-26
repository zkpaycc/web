import { describe, expect, it } from 'vitest';
import { findPhysicalSides } from './check-logical-classes.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

describe('the check for left and right', () => {
  it('passes on this repo', () => {
    expect(findPhysicalSides(THIS_REPO)).toEqual([]);
  });

  it.each([
    'margin-left: 4px',
    'padding-right: 4px',
    'scroll-margin-left: 4px',
    'border-left: 1px solid',
    'border-right-color: red',
    'border-top-left-radius: 4px',
    'border-bottom-right-radius: 4px',
    'left: 0',
    'right:0',
    'text-align: left',
    'float: right',
    'clear: left',
    '@apply ml-4',
  ])('refuses "%s" in a style sheet', (rule) => {
    const root = repoWith({ 'apps/shop/src/shop.css': `.a {\n  ${rule};\n}\n` });

    expect(findPhysicalSides(root)).toEqual([
      expect.objectContaining({ file: 'apps/shop/src/shop.css', line: 2 }),
    ]);
  });

  it.each([
    'margin-inline-start: 4px',
    'inset-inline-end: 0',
    'border-start-start-radius: 4px',
    'text-align: start',
    '--zk-left: 4px',
    'grid-template-areas: "left right"',
  ])('accepts "%s" in a style sheet', (rule) => {
    const root = repoWith({ 'apps/shop/src/shop.css': `.a { ${rule}; }` });

    expect(findPhysicalSides(root)).toEqual([]);
  });

  it.each([
    'ml-4',
    '-mr-2',
    'md:pl-[3px]',
    'hover:pr-px',
    'scroll-ml-4',
    'ml-(--gap)',
    'ml-auto',
    'left-0',
    '-right-1/2',
    'left-[3px]',
    'right-(--gap)',
    'left-auto',
    'right-full',
    'left-px',
    'border-l',
    'border-r-2',
    'rounded-l-lg',
    'rounded-tr',
    'rounded-bl-md',
    'text-left',
    'float-right',
    'clear-left',
  ])('refuses the class %s, also outside of className', (name) => {
    const root = repoWith({
      'packages/kit/src/button.ts': `export const button = cva('flex ${name} gap-2');\n`,
    });

    expect(findPhysicalSides(root)).toEqual([
      expect.objectContaining({ file: 'packages/kit/src/button.ts', line: 1 }),
    ]);
  });

  it.each([
    'ms-4 pe-2 start-0 text-start rounded-s-lg border-e',
    'Reads right-to-left',
    'left-aligned text',
    'the left-hand side',
    'html-4',
  ])('accepts "%s"', (text) => {
    const root = repoWith({ 'packages/kit/src/button.ts': `export const button = '${text}';` });

    expect(findPhysicalSides(root)).toEqual([]);
  });

  it('leaves tests alone', () => {
    const root = repoWith({ 'packages/kit/src/button.test.tsx': "const bad = 'ml-4';" });

    expect(findPhysicalSides(root)).toEqual([]);
  });
});
