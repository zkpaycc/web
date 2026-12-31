import { describe, expect, it } from 'vitest';
import packageJson from '../../package.json' with { type: 'json' };
import { RECOVER_CLI } from './recover-cli.ts';

const minorOf = (version = ''): string => version.split('.', 2).join('.');

describe('RECOVER_CLI', () => {
  it('names the release that knows the same contracts as these pages', () => {
    const [, version] = RECOVER_CLI.split('@');
    expect(minorOf(version)).toBe(minorOf(packageJson.dependencies['@zkpay/registry']));
  });
});
