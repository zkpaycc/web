import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test';

/** Runs the browser tests of a static site against its build, so build it first. */
export function siteTestConfig(port: number): PlaywrightTestConfig {
  const isCi = process.env['CI'] !== undefined;
  const origin = `http://127.0.0.1:${String(port)}`;
  return defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: isCi,
    retries: isCi ? 1 : 0,
    ...(isCi ? { workers: 2 } : {}),
    reporter: 'list',
    use: { baseURL: origin, trace: 'retain-on-failure' },
    projects: [
      { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
      { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    ],
    webServer: {
      command: `../../node_modules/.bin/vite preview --host 127.0.0.1 --port ${String(port)} --strictPort`,
      url: origin,
      reuseExistingServer: !isCi,
      timeout: 30_000,
    },
  });
}
