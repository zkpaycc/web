import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';
import { localHeaders } from '../../scripts/local-headers.ts';

const headers = localHeaders(
  readFileSync(new URL('public/_headers', import.meta.url), 'utf8'),
);

export default defineConfig({
  plugins: [react(), brandIcons({ name: 'zkpay dashboard' })],
  server: { port: 5174, headers },
  preview: { port: 4174, headers },
  build: {
    target: 'es2024',
    sourcemap: false,
  },
});
