import process from 'node:process';
import { defineConfig, devices } from '@playwright/test';

const SITE = 'http://127.0.0.1:4177';
const isCi = process.env['CI'] !== undefined;

export default defineConfig({
  testDir: './e2e',
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: SITE, reducedMotion: 'reduce', trace: 'retain-on-failure' },
  projects: [{ name: 'chromium', use: devices['Desktop Chrome'] }],
  webServer: {
    command: '../../node_modules/.bin/vite preview --host 127.0.0.1 --port 4177 --strictPort',
    url: SITE,
    reuseExistingServer: !isCi,
    timeout: 30_000,
  },
});
