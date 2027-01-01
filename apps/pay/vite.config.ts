import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Connect, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { brandIcons } from '../../scripts/brand-icons.ts';
import { parseHeadersFile, type Headers } from '../../scripts/headers-file.ts';
import { localHeaders } from '../../scripts/local-headers.ts';

const isSingleFileMirror = process.env['VITE_MIRROR_SINGLEFILE'] === '1';
const isMirrorBuild = process.env['VITE_ROUTE_MODE'] === 'mirror' || isSingleFileMirror;

const headersFile = fs.readFileSync(new URL('public/_headers', import.meta.url), 'utf8');
const previewHeaders = localHeaders(headersFile);
const checkoutHeaders = parseHeadersFile(headersFile).get('/p/*');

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

const devServerHeaders = {
  ...previewHeaders,
  'content-security-policy': relaxDevCsp(previewHeaders['content-security-policy'] ?? ''),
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

/** Vite's own `headers` option can't do this: it is the same for every path, and replaces what a middleware set. */
function localHeadersPlugin(): Plugin {
  const send =
    (siteHeaders: Headers): Connect.NextHandleFunction =>
    (req, res, next) => {
      const isCheckout = /^\/p\//i.test(req.url ?? '');
      const headers = isCheckout ? { ...siteHeaders, ...checkoutHeaders } : siteHeaders;
      for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
      next();
    };
  return {
    name: 'zkpay-local-headers',
    configureServer({ middlewares }) {
      middlewares.use(send(devServerHeaders));
    },
    configurePreviewServer({ middlewares }) {
      middlewares.use(send(previewHeaders));
    },
  };
}

export default defineConfig({
  base: isMirrorBuild ? './' : '/',
  plugins: [
    react(),
    tailwindcss(),
    devServerCspPlugin(),
    localHeadersPlugin(),
    ...(isMirrorBuild ? [] : [brandIcons({ name: 'zkpay' })]),
    ...(isSingleFileMirror ? [viteSingleFile(), singleFileMirrorCspPlugin()] : []),
  ],
  server: { port: 5173 },
  preview: { port: 4173 },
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
