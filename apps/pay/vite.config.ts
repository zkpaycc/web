import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { brandIcons } from '../../scripts/brand-icons.ts';

const isSingleFileMirror = process.env['VITE_MIRROR_SINGLEFILE'] === '1';
const isMirrorBuild = process.env['VITE_ROUTE_MODE'] === 'mirror' || isSingleFileMirror;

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

function singleFileMirrorCspPlugin(): Plugin {
  return {
    name: 'zkpay-mirror-csp-hashes',
    enforce: 'post',
    writeBundle(outputOptions): void {
      const outDir = outputOptions.dir;
      if (outDir === undefined) return;
      const htmlPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(htmlPath)) return;

      // HTML parsers replace a raw NUL in an inline script, which breaks the script and its CSP hash.
      const html = fs
        .readFileSync(htmlPath, 'utf8')
        .replaceAll('\r\n', '\n')
        .replace(
          /(<script[^>]*>)([\s\S]*?)(<\/script>)/gi,
          (_m, open: string, body: string, close: string) =>
            `${open}${body.replaceAll('\0', '\\x00')}${close}`,
        );
      const hashTags = (tag: 'script' | 'style'): string[] => {
        const re = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
        const hashes: string[] = [];
        for (const m of html.matchAll(re)) {
          const content = m[1] ?? '';
          if (content.length === 0) continue;
          const digest = createHash('sha256').update(content, 'utf8').digest('base64');
          hashes.push(`'sha256-${digest}'`);
        }
        return hashes;
      };

      const scriptHashes = hashTags('script');
      const styleHashes = hashTags('style');
      if (scriptHashes.length === 0 && styleHashes.length === 0) return;

      const csp = [
        "default-src 'none'",
        `script-src ${scriptHashes.join(' ')}`,
        `style-src ${styleHashes.join(' ')}`,
        "img-src 'self' data:",
        "font-src 'none'",
        "object-src 'none'",
        "frame-src 'none'",
        "connect-src https: wss: http://127.0.0.1:* http://localhost:*",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ');

      const updated = html.replace(
        /<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*"\s*\/>/i,
        `<meta http-equiv="Content-Security-Policy" content="${csp}" />`,
      );
      fs.writeFileSync(htmlPath, updated, 'utf8');
    },
  };
}

function relaxDevCsp(csp: string): string {
  return csp
    .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
    .replace("style-src 'self'", "style-src 'self' 'unsafe-inline'");
}

const DEV_SERVER_HEADERS = {
  ...DEV_SECURITY_HEADERS,
  'Content-Security-Policy': relaxDevCsp(DEV_SECURITY_HEADERS['Content-Security-Policy']),
} as const;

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

function payCoopMiddleware(): Plugin {
  return {
    name: 'zkpay-pay-coop-override',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (/^\/[pP]\//.test(req.url ?? '')) {
          res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (/^\/[pP]\//.test(req.url ?? '')) {
          res.setHeader('Cross-Origin-Opener-Policy', 'unsafe-none');
        }
        next();
      });
    },
  };
}

export default defineConfig({
  base: isMirrorBuild ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    devServerCspPlugin(),
    payCoopMiddleware(),
    ...(isMirrorBuild ? [] : [brandIcons({ name: 'zkpay' })]),
    ...(isSingleFileMirror ? [viteSingleFile(), singleFileMirrorCspPlugin()] : []),
  ],
  server: {
    port: 5173,
    headers: DEV_SERVER_HEADERS,
  },
  preview: {
    port: 4173,
    headers: DEV_SECURITY_HEADERS,
  },
  build: {
    target: 'es2024',
    sourcemap: false,
    copyPublicDir: !isSingleFileMirror,
    ...(isSingleFileMirror
      ? {}
      : {
          rolldownOptions: {
            output: {
              codeSplitting: {
                groups: [
                  {
                    name: 'build-mode',
                    test: /[/\\]src[/\\]buildMode\.ts$/,
                  },
                  { name: 'libraries', test: /[/\\]node_modules[/\\]/, tags: ['$initial'] },
                  { name: 'first-load', tags: ['$initial'] },
                ],
              },
            },
          },
        }),
  },
});
