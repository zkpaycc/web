import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  REQUIRED_STRICT_FLAGS,
  STRICT_FAMILY_SUBFLAGS,
  checkTsconfigs,
  findTsconfigFiles,
  resolveTscBinary,
  validateCompilerOptions,
} from './check-tsconfigs.ts';

const repoRoot = path.resolve(import.meta.dirname, '..');
const tscBin = resolveTscBinary(repoRoot);
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zkpay-web-tsconfig-check-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir !== undefined) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('check-tsconfigs', () => {
  it('passes across the root and all workspace tsconfigs', () => {
    const result = checkTsconfigs(repoRoot, tscBin);
    expect(result.checked).toEqual([
      'apps/dashboard/tsconfig.json',
      'apps/docs/tsconfig.json',
      'apps/homepage/tsconfig.json',
      'apps/pay/tsconfig.json',
      'apps/pos/tsconfig.json',
      'apps/realtime/test/tsconfig.json',
      'apps/realtime/tsconfig.json',
      'packages/i18n/tsconfig.json',
      'packages/site/tsconfig.json',
      'packages/ui/e2e/tsconfig.json',
      'packages/ui/tsconfig.json',
      'packages/wallets/tsconfig.json',
      'tsconfig.base.json',
      'tsconfig.json',
    ]);
    expect(result.failures).toEqual([]);
  });

  it('rejects any required D-153 flag set to false or omitted', () => {
    const validOptions: Record<string, unknown> = Object.fromEntries(
      REQUIRED_STRICT_FLAGS.map((flag) => [flag, true]),
    );
    expect(validateCompilerOptions(validOptions)).toEqual([]);

    for (const flag of REQUIRED_STRICT_FLAGS) {
      const disabled = { ...validOptions, [flag]: false };
      const errors = validateCompilerOptions(disabled);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(flag);
    }
  });

  it('rejects any strict-family sub-flag explicitly overridden to false', () => {
    const validOptions: Record<string, unknown> = Object.fromEntries(
      REQUIRED_STRICT_FLAGS.map((flag) => [flag, true]),
    );

    for (const subflag of STRICT_FAMILY_SUBFLAGS) {
      const weakened = { ...validOptions, [subflag]: false };
      const errors = validateCompilerOptions(weakened);
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(subflag);
    }
  });

  it('fails when a workspace package tsconfig disables a D-153 flag via real tsc --showConfig', () => {
    const dir = createTempDir();
    fs.mkdirSync(path.join(dir, 'packages', 'demo', 'src'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'packages', 'demo', 'src', 'index.ts'), 'export const x = 1;\n');
    fs.writeFileSync(
      path.join(dir, 'tsconfig.base.json'),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noUncheckedIndexedAccess: true,
          exactOptionalPropertyTypes: true,
          noImplicitOverride: true,
          noPropertyAccessFromIndexSignature: true,
          noImplicitReturns: true,
          noFallthroughCasesInSwitch: true,
        },
      }),
    );
    fs.writeFileSync(
      path.join(dir, 'packages', 'demo', 'tsconfig.json'),
      JSON.stringify({
        extends: '../../tsconfig.base.json',
        compilerOptions: {
          noUncheckedIndexedAccess: false,
        },
        include: ['src/**/*.ts'],
      }),
    );

    const result = checkTsconfigs(dir, tscBin);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]?.file).toBe(path.join('packages', 'demo', 'tsconfig.json'));
    expect(result.failures[0]?.errors[0]).toContain('noUncheckedIndexedAccess');
  });

  it('ignores node_modules and dist directories during discovery', () => {
    const dir = createTempDir();
    fs.mkdirSync(path.join(dir, 'node_modules', 'pkg'), { recursive: true });
    fs.mkdirSync(path.join(dir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'tsconfig.json'), '{}');
    fs.writeFileSync(path.join(dir, 'node_modules', 'pkg', 'tsconfig.json'), '{}');
    fs.writeFileSync(path.join(dir, 'dist', 'tsconfig.json'), '{}');

    expect(findTsconfigFiles(dir)).toEqual(['tsconfig.json']);
  });
});
