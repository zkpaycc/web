import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scanLogicalViolations } from './check-logical-classes.ts';
import { scanWebHygiene } from './check-no-analytics.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('web hygiene and logical CSS guards (DS-03, UX-03, D-93, D-168)', () => {
  it('finds zero physical directional CSS/class tokens across packages and apps', () => {
    expect(scanLogicalViolations(ROOT)).toEqual([]);
  });

  it('finds zero analytics scripts, ethers/siwe imports, or v1 artifacts', () => {
    expect(scanWebHygiene(ROOT)).toEqual([]);
  });
});
