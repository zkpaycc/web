import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { brandIcons } from '../../scripts/brand-icons.ts';
import { localHeaders } from '../../scripts/local-headers.ts';

const headers = localHeaders(readFileSync(new URL('public/_headers', import.meta.url), 'utf8'));

function relaxDevCsp(csp: string): string {
  return csp
    .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
    .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
}

const devServerHeaders: Record<string, string> = {
  ...headers,
  'content-security-policy': relaxDevCsp(headers['content-security-policy'] ?? ''),
};

function devServerCspPlugin(): Plugin {
  return {
    name: 'zkpay-dev-server-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(
        /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)(")/i,
        (_match, open: string, csp: string, close: string) => `${open}${relaxDevCsp(csp)}${close}`,
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devServerCspPlugin(), brandIcons({ name: 'zkpay dashboard' })],
  server: { port: 5174, headers: devServerHeaders },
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
