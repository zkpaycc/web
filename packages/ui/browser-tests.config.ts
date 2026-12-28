import process from 'node:process';
import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

const VITE = '../../node_modules/.bin/vite';
/** Vite refuses a second preview of the same project, and an app can have several builds to test. */
const PREVIEW = `${VITE} preview --bypass-lock --host 127.0.0.1 --strictPort`;
const isCi = process.env['CI'] !== undefined;

interface TestedBuild {
  readonly port: number;
  readonly outDir?: string;
  readonly env?: Readonly<Record<string, string>>;
}

const originOf = (port: number): string => `http://127.0.0.1:${String(port)}`;

/**
 * Every run builds anew and refuses to use a server that is already there, so no test ever looks at an old
 * build.
 */
export function browserTestConfig(builds: readonly [TestedBuild, ...TestedBuild[]]): PlaywrightTestConfig {
  return defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    timeout: 60_000,
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    ...(isCi ? { workers: 2 } : {}),
    reporter: isCi ? [['github'], ['list']] : 'list',
    use: { baseURL: originOf(builds[0].port), trace: 'retain-on-failure' },
    projects: [
      { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
      { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    ],
    webServer: builds.map(({ port, outDir = 'dist', env = {} }) => ({
      command: `${VITE} build --outDir ${outDir} && ${PREVIEW} --outDir ${outDir} --port ${String(port)}`,
      env: { ...env },
      url: originOf(port),
      reuseExistingServer: false,
      timeout: 60_000,
    })),
  });
}
