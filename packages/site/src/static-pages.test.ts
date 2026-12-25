import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { build, createServer, type InlineConfig } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { staticPages } from './static-pages.ts';

const PAGES = `
import fs from 'node:fs';
const costs = fs.readFileSync(new URL('./costs.md', import.meta.url), 'utf8');
export const site = {
  url: 'https://example.test',
  name: 'Example',
  pages: [
    { path: '/', title: 'Home', description: 'The home page.', body: <main><h1>Home</h1></main> },
    { path: '/fees', title: 'Fees', description: 'Costs.', body: <main><h1>Fees</h1>{costs}</main> },
    { path: '/built', title: 'Built', description: 'How.', body: <main>{import.meta.env.MODE} {VERSION}</main> },
  ],
  notFound: { title: 'Not found', body: <main><h1>Nothing here</h1></main> },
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
    fs.writeFileSync(path.join(root, 'costs.md'), 'It costs 0.5%.');
    fs.writeFileSync(path.join(root, 'index.html'), TEMPLATE);
    fs.writeFileSync(path.join(root, 'main.ts'), 'document.title += "!";');
    fs.writeFileSync(
      path.join(root, 'tsconfig.json'),
      JSON.stringify({ compilerOptions: { jsx: 'react-jsx' } }),
    );
    config = {
      root,
      configFile: false,
      logLevel: 'silent',
      define: { VERSION: JSON.stringify('1.2.3') },
      plugins: [staticPages('/pages.tsx')],
    };
  });

  afterAll(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  async function get(origin: string, pathname: string): Promise<[status: number, body: string]> {
    const response = await fetch(new URL(pathname, origin));
    return [response.status, await response.text()];
  }

  it('writes every page with the built script in it, and the picture that the pages point to', async () => {
    await build(config);
    const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
    const fees = fs.readFileSync(path.join(root, 'dist/fees.html'), 'utf8');

    expect(home).toContain('<h1>Home</h1>');
    expect(fees).toContain('<h1>Fees</h1>');
    for (const html of [home, fees]) {
      expect(html).toMatch(/<script type="module" crossorigin src="\/assets\/index-[\w-]+\.js">/);
    }
    expect(fs.existsSync(path.join(root, 'dist/share.png'))).toBe(true);
  });

  it("builds the pages with the app's own mode and constants", async () => {
    await build(config);

    expect(fs.readFileSync(path.join(root, 'dist/built.html'), 'utf8')).toContain('<main>production 1.2.3</main>');
  });

  it('renders the same pages in the dev server, with the texts as they are now', async () => {
    const server = await createServer({ ...config, server: { host: '127.0.0.1', port: 0 } });
    try {
      await server.listen();
      const { port } = server.httpServer?.address() as AddressInfo;
      const origin = `http://127.0.0.1:${String(port)}`;

      expect(await get(origin, '/')).toEqual([200, expect.stringContaining('<h1>Home</h1>')]);
      expect(await get(origin, '/fees')).toEqual([200, expect.stringContaining('<h1>Fees</h1>')]);
      expect(await get(origin, '/nope')).toEqual([
        404,
        expect.stringContaining('<h1>Nothing here</h1>'),
      ]);
      expect((await get(origin, '/main.ts'))[1]).toContain('document.title');
      expect(await get(origin, '/fees.md')).toEqual([200, expect.stringContaining('# Fees')]);

      fs.writeFileSync(path.join(root, 'costs.md'), 'It is cheap.');
      expect((await get(origin, '/fees'))[1]).toContain('It is cheap.');
    } finally {
      await server.close();
    }
  });
});
