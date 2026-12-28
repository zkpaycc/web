import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';
import { localHeaders } from '../../scripts/local-headers.ts';

const headers = localHeaders(readFileSync(new URL('public/_headers', import.meta.url), 'utf8'));

export default defineConfig({
  plugins: [react(), tailwindcss(), brandIcons({ name: 'zkpay dashboard' })],
  server: { port: 5174, headers },
  preview: { port: 4177, headers },
  build: {
    target: 'es2024',
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'libraries', test: /[/\\]node_modules[/\\]/, tags: ['$initial'] },
            { name: 'first-load', tags: ['$initial'] },
            {
              name: 'screens',
              test: /[/\\](?:apps[/\\]dashboard[/\\]src|packages[/\\](?:ui|i18n)[/\\]src)[/\\]/,
            },
          ],
        },
      },
    },
  },
});
