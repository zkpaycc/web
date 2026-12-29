import { describe, expect, it } from 'vitest';
import { findHomePaths } from './check-home-paths.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

const MAC_HOME = ['', 'Users', 'alice', ''].join('/');
const LINUX_HOME = ['', 'home', 'alice', ''].join('/');
const WINDOWS_HOME = ['C:', 'Users', 'Alice Smith', ''].join('\\');

describe('the check for paths into a home directory', () => {
  it('passes on this repo', () => {
    expect(findHomePaths(THIS_REPO)).toEqual([]);
  });

  it.each([
    ['macOS', `overrides:\n  sdk: link:${MAC_HOME}sdk\n`],
    ['macOS, without a folder in it', `\ncwd: ${MAC_HOME.slice(0, -1)}\n`],
    ['Linux', `\nfile:${LINUX_HOME}key.json\n`],
    ['Windows', `\n${WINDOWS_HOME}code\n`],
    ['Windows, escaped in JSON', `\n${JSON.stringify({ cwd: `${WINDOWS_HOME}code` })}\n`],
  ])('refuses one of %s', (_system, content) => {
    expect(findHomePaths(repoWith({ 'pnpm-workspace.yaml': content }))).toEqual([
      expect.objectContaining({ file: 'pnpm-workspace.yaml', line: 2 }),
    ]);
  });

  it('accepts paths that name nobody', () => {
    const content = '/Users/<name>/code\n/home/$USER/code\n~/code\nsrc/home/pages/index.ts\n';

    expect(findHomePaths(repoWith({ 'notes.md': content }))).toEqual([]);
  });
});
