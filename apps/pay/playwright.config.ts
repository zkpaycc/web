import { devices } from '@playwright/test';
import { browserTestConfig } from '@zkpay/ui/browser-config';
import { ZKPAY_API, ZKPAY_REALTIME } from './e2e/network.ts';

const config = browserTestConfig([
  { port: 4173 },
  { port: 4273, outDir: 'dist-with-zkpay', env: { VITE_API_URL: ZKPAY_API, VITE_REALTIME_URL: ZKPAY_REALTIME } },
  { port: 4373, outDir: 'dist-mirror', env: { VITE_ROUTE_MODE: 'mirror', VITE_MIRROR_SINGLEFILE: '1' } },
]);

export default {
  ...config,
  projects: [
    ...(config.projects ?? []),
    { name: 'firefox', testMatch: ['copying.spec.ts', 'way-back.spec.ts'], use: { ...devices['Desktop Firefox'] } },
  ],
};
