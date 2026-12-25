import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { build, createServer, type InlineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { staticPages } from './static-pages.ts';

const PAGES = `
export const site = {
  url: 'https://example.test',
  name: 'Example',
  pages: [
    { path: '/', title: 'Home', description: 'The home page.', body: <main><h1>Home</h1></main> },
    { path: '/fees', title: 'Fees', description: 'Costs.', body: <main><h1>Fees</h1></main> },
  ],
  notFound: { title: 'Not found', description: 'Nothing.', body: <main><h1>Nothing here</h1></main> },
  llmsNotes: [],
  llmsLinks: [],
};
`;
const TEMPLATE =
  '<!doctype html><html><head><!--page-head--></head>' +
  '<body><!--page-body--><script type="module" src="/main.ts"></script></body></html>';

describe('staticPages', () => {
  let root: string;
  let config: InlineConfig;

  beforeAll(() => {
    root = fs.mkdtempSync(path.join(import.meta.dirname, '../node_modules/.test-site-'));
    fs.writeFileSync(path.join(root, 'pages.tsx'), PAGES);
    fs.writeFileSync(path.join(root, 'index.html'), TEMPLATE);
    fs.writeFileSync(path.join(root, 'main.ts'), 'document.title += "!";');
    fs.writeFileSync(
      path.join(root, 'tsconfig.json'),
      JSON.stringify({ compilerOptions: { jsx: 'react-jsx' } }),
    );
    config = { root, configFile: false, logLevel: 'silent', plugins: [staticPages('/pages.tsx')] };
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  async function get(origin: string, pathname: string): Promise<[status: number, body: string]> {
    const response = await fetch(new URL(pathname, origin));
    return [response.status, await response.text()];
  }

  it('writes every page with the built script in it', async () => {
    await build(config);
    const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
    const fees = fs.readFileSync(path.join(root, 'dist/fees.html'), 'utf8');

    expect(home).toContain('<h1>Home</h1>');
    expect(fees).toContain('<h1>Fees</h1>');
    for (const html of [home, fees]) {
      expect(html).toMatch(/<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js">/);
    }
  });

  it('renders the same pages in the dev server', async () => {
    const server = await createServer({ ...config, server: { host: '127.0.0.1', port: 0 } });
    try {
      await server.listen();
      const { port } = server.httpServer?.address() as AddressInfo;
      const origin = `http://127.0.0.1:${String(port)}`;

      expect(await get(origin, '/fees')).toEqual([200, expect.stringContaining('<h1>Fees</h1>')]);
      expect(await get(origin, '/nope')).toEqual([
        404,
        expect.stringContaining('<h1>Nothing here</h1>'),
      ]);
      expect((await get(origin, '/main.ts'))[1]).toContain('document.title');
    } finally {
      await server.close();
    }
  });
});
