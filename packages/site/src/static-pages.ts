import fs from 'node:fs';
import type { ServerResponse } from 'node:http';
import path from 'node:path';
import { createServer, type Connect, type Plugin, type ResolvedConfig, type ViteDevServer } from 'vite';
import { renderPage, renderSite, type Site } from './site.ts';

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

function pagePath(request: Connect.IncomingMessage): string | null {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  return path.extname(pathname) === '' && !/^\/(@|__)/.test(pathname) ? pathname : null;
}

function sendHtml(response: ServerResponse, status: number, html: string): void {
  response.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(html);
}

/** Turns the pages that `entry` exports as `site` into HTML files, with `index.html` as the template. */
export function staticPages(entry: string): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'zkpay-static-pages',
    enforce: 'post',
    config: () => ({ appType: 'mpa' }),
    configResolved(resolved) {
      config = resolved;
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = pagePath(request);
        if (pathname === null) {
          next();
          return;
        }
        const respond = async (): Promise<void> => {
          server.environments.ssr.moduleGraph.invalidateAll();
          const site = await loadSite(server, entry);
          const page = site.pages.find((candidate) => candidate.path === pathname);
          const template = fs.readFileSync(path.join(config.root, 'index.html'), 'utf8');
          const html = renderPage(site, page ?? site.notFound, template);
          sendHtml(
            response,
            page === undefined ? 404 : 200,
            await server.transformIndexHtml(pathname, html),
          );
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
      },
    },
  };
}
