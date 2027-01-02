import { describe, expect, it } from 'vitest';
import { checkSdkVersions } from './check-sdk-versions.ts';
import { THIS_REPO, repoWith } from './test-repo.ts';

const WORKSPACE_YAML = `packages:
  - 'apps/*'
  - 'packages/*'
catalog:
  '@zkpay/chains': 2.10.0
  '@zkpay/checkout': 2.10.0
  '@zkpay/core': 2.10.0
  '@zkpay/registry': 2.10.0
  '@zkpay/sdk': 2.10.0
`;

const SDK_RELEASE = `export const CHECKOUT_VERSION = '2.10.0';
export const RECOVER_CLI_VERSION = '2.10.0';
`;

function validRepo(overrides: Readonly<Record<string, string>> = {}): string {
  return repoWith({
    'pnpm-workspace.yaml': WORKSPACE_YAML,
    'package.json': JSON.stringify({
      dependencies: {
        '@zkpay/chains': 'catalog:',
        '@zkpay/checkout': 'catalog:',
        '@zkpay/core': 'catalog:',
        '@zkpay/registry': 'catalog:',
        '@zkpay/sdk': 'catalog:',
      },
    }),
    'apps/pay/package.json': JSON.stringify({
      dependencies: {
        '@zkpay/sdk': 'catalog:',
      },
    }),
    'packages/ui/src/lib/sdk-release.ts': SDK_RELEASE,
    ...overrides,
  });
}

describe('the check for centralized SDK versions', () => {
  it('passes on this repo', () => {
    expect(checkSdkVersions(THIS_REPO)).toEqual([]);
  });

  it('rejects a workspace package.json that hardcodes a version instead of catalog:', () => {
    const root = validRepo({
      'apps/pay/package.json': JSON.stringify({
        dependencies: {
          '@zkpay/sdk': '2.10.0',
        },
      }),
    });

    expect(checkSdkVersions(root)).toEqual([
      expect.objectContaining({
        file: 'apps/pay/package.json',
        message: expect.stringContaining('must use "catalog:"') as string,
      }),
    ]);
  });

  it('rejects catalog entries with mismatched major.minor versions', () => {
    const root = validRepo({
      'pnpm-workspace.yaml': WORKSPACE_YAML.replace("'@zkpay/sdk': 2.10.0", "'@zkpay/sdk': 2.9.0"),
    });

    expect(checkSdkVersions(root)).toEqual([
      expect.objectContaining({
        file: 'pnpm-workspace.yaml',
        message: expect.stringContaining('share one major.minor release') as string,
      }),
    ]);
  });

  it('rejects CHECKOUT_VERSION drifting from the catalog', () => {
    const root = validRepo({
      'packages/ui/src/lib/sdk-release.ts': SDK_RELEASE.replace(
        "CHECKOUT_VERSION = '2.10.0'",
        "CHECKOUT_VERSION = '2.10.1'",
      ),
    });

    expect(checkSdkVersions(root)).toEqual([
      expect.objectContaining({
        file: 'packages/ui/src/lib/sdk-release.ts',
        message: expect.stringContaining('CHECKOUT_VERSION "2.10.1"') as string,
      }),
    ]);
  });

  it('rejects RECOVER_CLI_VERSION on another minor release while allowing a patch bump', () => {
    const patchBump = validRepo({
      'packages/ui/src/lib/sdk-release.ts': SDK_RELEASE.replace(
        "RECOVER_CLI_VERSION = '2.10.0'",
        "RECOVER_CLI_VERSION = '2.10.1'",
      ),
    });
    expect(checkSdkVersions(patchBump)).toEqual([]);

    const minorDrift = validRepo({
      'packages/ui/src/lib/sdk-release.ts': SDK_RELEASE.replace(
        "RECOVER_CLI_VERSION = '2.10.0'",
        "RECOVER_CLI_VERSION = '2.9.0'",
      ),
    });
    expect(checkSdkVersions(minorDrift)).toEqual([
      expect.objectContaining({
        file: 'packages/ui/src/lib/sdk-release.ts',
        message: expect.stringContaining('RECOVER_CLI_VERSION "2.9.0"') as string,
      }),
    ]);
  });

  it('rejects hardcoded SDK or recover CLI versions in docs and app sources', () => {
    const root = validRepo({
      'apps/docs/content/guide.md': 'Run `npx zkpay-recover@2.10.0 show <id>`.\n',
      'apps/dashboard/src/Snippet.tsx':
        "export const url = 'https://unpkg.com/@zkpay/checkout@2.10.0/dist/browser.js';\n",
    });

    expect(checkSdkVersions(root)).toEqual([
      expect.objectContaining({ file: 'apps/dashboard/src/Snippet.tsx', line: 1 }),
      expect.objectContaining({ file: 'apps/docs/content/guide.md', line: 1 }),
    ]);
  });
});
