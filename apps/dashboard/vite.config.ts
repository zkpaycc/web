import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';

const DEV_SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'none'; connect-src 'self' https: wss: http://127.0.0.1:* http://localhost:*; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy':
    'accelerometer=(), autoplay=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()',
} as const;

export default defineConfig({
  plugins: [react(), brandIcons({ name: 'zkpay dashboard' })],
  server: {
    port: 5174,
    headers: DEV_SECURITY_HEADERS,
  },
  preview: {
    port: 4174,
    headers: DEV_SECURITY_HEADERS,
  },
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
