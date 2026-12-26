import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findInLines, listFiles } from './repo.ts';
import { repoWith } from './test-repo.ts';

describe('listFiles', () => {
  it('finds new files as well as those in git, in every folder', () => {
    const root = repoWith({ 'a.css': '', 'apps/shop/src/b.css': '', 'apps/shop/src/b.ts': '' });
    execFileSync('git', ['add', 'a.css'], { cwd: root });

    expect(listFiles(root, '*.css')).toEqual(['a.css', 'apps/shop/src/b.css']);
  });

  it('leaves out what git ignores, such as builds and packages', () => {
    const root = repoWith({
      '.gitignore': 'node_modules/\ndist*/\n',
      'apps/shop/dist/a.css': '',
      'apps/shop/dist-mirror/a.css': '',
      'node_modules/dep/a.css': '',
      'apps/shop/a.css': '',
    });

    expect(listFiles(root, '*.css')).toEqual(['apps/shop/a.css']);
  });

  it('leaves out a file that is deleted but still in the index', () => {
    const root = repoWith({ 'a.css': '', 'b.css': '' });
    execFileSync('git', ['add', '.'], { cwd: root });
    fs.rmSync(path.join(root, 'a.css'));

    expect(listFiles(root, '*.css')).toEqual(['b.css']);
  });
});

describe('findInLines', () => {
  it('names the file, the line and the words for everything it finds', () => {
    const root = repoWith({ 'a.txt': 'fine\nbad and bad\n', 'b.txt': 'bad\n' });

    expect(findInLines(root, ['a.txt', 'b.txt'], [{ pattern: /\bbad\b/g, message: 'write good' }])).toEqual([
      { file: 'a.txt', line: 2, message: '"bad": write good' },
      { file: 'a.txt', line: 2, message: '"bad": write good' },
      { file: 'b.txt', line: 1, message: '"bad": write good' },
    ]);
  });
});

describe('a check on the command line', () => {
  const check = (page: string) =>
    spawnSync(process.execPath, [path.join(import.meta.dirname, 'check-no-analytics.ts')], {
      cwd: repoWith({ 'apps/shop/index.html': page }),
      encoding: 'utf8',
    });

  it('fails, and prints the file, the line and the reason', () => {
    const { status, stderr } = check('<head>\n<script src="https://plausible.io/js/script.js"></script>');

    expect(stderr).toMatch(/^FAIL apps\/shop\/index\.html:2 "plausible\.io": .+\n$/);
    expect(status).toBe(1);
  });

  it('says so when all is fine', () => {
    const { status, stdout } = check('<head></head>');

    expect(stdout).toMatch(/^OK: /);
    expect(status).toBe(0);
  });
});
