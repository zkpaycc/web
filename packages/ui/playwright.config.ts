import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const isCi = process.env['CI'] !== undefined;
const origin = 'http://127.0.0.1:4177';

export default defineConfig({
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
    command:
      '../../node_modules/.bin/vite build && ../../node_modules/.bin/vite preview --host 127.0.0.1 --port 4177 --strictPort',
    url: origin,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
