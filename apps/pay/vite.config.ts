import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const isSingleFileMirror = process.env['VITE_MIRROR_SINGLEFILE'] === '1';
const isMirrorBuild = process.env['VITE_ROUTE_MODE'] === 'mirror' || isSingleFileMirror;

/**
 * For single-file offline mirror builds (`PAY-09`), computes exact SHA-256 CSP hashes AFTER
 * `vite-plugin-singlefile` emits the inlined HTML, keeping strict CSP with ZERO `'unsafe-inline'`.
 */
function singleFileMirrorCspPlugin(): Plugin {
  return {
    name: 'zkpay-mirror-csp-hashes',
    enforce: 'post',
    writeBundle(outputOptions): void {
      const outDir = outputOptions.dir;
      if (outDir === undefined) return;
      const htmlPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(htmlPath)) return;

      const html = fs.readFileSync(htmlPath, 'utf8');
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

export default defineConfig({
  base: isMirrorBuild ? './' : '/',
  plugins: [
    react(),
    ...(isSingleFileMirror ? [viteSingleFile(), singleFileMirrorCspPlugin()] : []),
  ],
  server: {
    port: 5173,
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https: wss: http://127.0.0.1:* http://localhost:*; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
    },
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
                ],
              },
            },
          },
        }),
  },
});
