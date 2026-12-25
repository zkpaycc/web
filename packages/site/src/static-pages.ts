import fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import path from 'node:path';
import { createServer, type Plugin, type ResolvedConfig, type ViteDevServer } from 'vite';
import { SHARE_PICTURE } from './share-picture.ts';
import { renderSite, type Site } from './site.ts';

async function loadSite(server: ViteDevServer, entry: string): Promise<Site> {
  const { site } = (await server.ssrLoadModule(entry)) as { site: Site };
  return site;
}

/** The entry is TypeScript with JSX, which Node cannot import by itself. */
async function loadSiteOnce({ root, mode, define = {} }: ResolvedConfig, entry: string): Promise<Site> {
  const server = await createServer({
    root,
    mode,
    define,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    return await loadSite(server, entry);
  } finally {
    await server.close();
  }
}

function send(response: ServerResponse, status: number, type: 'html' | 'plain', body: string): void {
  response.writeHead(status, { 'Content-Type': `text/${type}; charset=utf-8` });
  response.end(body);
}

/** Turns the pages that `entry` exports as `site` into HTML files, with `index.html` as the template. */
export function staticPages(entry: string): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'zkpay-static-pages',
    config: () => ({ appType: 'mpa' }),
    configResolved(resolved) {
      config = resolved;
    },
    /** Vite calls the inner function once its own handlers are in place. They rewrite `/` in `request.url`. */
    configureServer: (server) => () => {
      server.middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.originalUrl ?? '/', 'http://localhost');
        const respond = async (): Promise<void> => {
          server.environments.ssr.moduleGraph.invalidateAll();
          const template = fs.readFileSync(path.join(config.root, 'index.html'), 'utf8');
          const files = renderSite(await loadSite(server, entry), template);
          const name = pathname === '/' ? 'index' : pathname.slice(1);
          const text = files.get(name);
          if (text !== undefined) {
            send(response, 200, 'plain', text);
            return;
          }
          const page = files.get(`${name}.html`);
          const html = await server.transformIndexHtml(pathname, page ?? files.get('404.html') ?? '');
          send(response, page === undefined ? 404 : 200, 'html', html);
        };
        respond().catch(next);
      });
    },
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const template = bundle['index.html'];
        if (template?.type !== 'asset') throw new Error('The build has no index.html');
        const files = renderSite(
          await loadSiteOnce(config, entry),
          Buffer.from(template.source).toString('utf8'),
        );
        for (const [fileName, source] of files) {
          if (fileName === 'index.html') template.source = source;
          else this.emitFile({ type: 'asset', fileName, source });
        }
        this.emitFile({ type: 'asset', fileName: 'share.png', source: fs.readFileSync(SHARE_PICTURE) });
      },
    },
  };
}
