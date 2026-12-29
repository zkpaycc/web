import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const REPO = new URL('../../../', import.meta.url);

it('names no source in this repo that has moved', () => {
  const claims = readFileSync(new URL('../CLAIMS.md', import.meta.url), 'utf8');
  const paths = [...claims.matchAll(/`((?:apps|packages)\/[^`]+)`/g)].map(([, path = '']) => path);

  expect(paths).not.toHaveLength(0);
  expect(paths.filter((path) => !existsSync(new URL(path, REPO)))).toEqual([]);
});
