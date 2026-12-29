import type { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { AGENT_NOTES } from './agents.ts';
import { brokenLinks, renderSite, type LayoutProps, type Site } from './site.ts';

const TEMPLATE =
  '<!doctype html><html><head><!--page-head--></head><body><!--page-body--></body></html>';

function Layout({ path, children }: LayoutProps): ReactElement {
  return (
    <>
      <header>Menu of {path ?? 'no page'}</header>
      <main>{children}</main>
    </>
  );
}

const SITE: Site = {
  url: 'https://docs.example.test',
  name: 'Test docs',
  pages: [
    {
      path: '/',
      title: 'Start & go',
      description: 'The "first" page.',
      content: (
        <>
          <h1 id="top">Start</h1>
          <a href="/fees#small">Fees</a>
        </>
      ),
    },
    {
      path: '/fees',
      title: 'Fees',
      description: 'What it costs.',
      content: (
        <>
          <h1 id="small">Fees</h1>
          <a href="/#top">Back</a>
        </>
      ),
      markdown: '# Fees, as written\n',
    },
    {
      path: '/api',
      title: 'API reference',
      description: 'Every route.',
      content: <p>API</p>,
    },
  ],
  notFound: { title: 'Page not found', content: <p>Nothing</p> },
  Layout,
  llmsLinks: [{ title: 'OpenAPI', url: 'https://api.example.test/openapi.json', description: 'Routes' }],
  textFiles: { '.well-known/security.txt': 'Contact: mailto:help@example.test\n' },
};

describe('renderSite', () => {
  const files = renderSite(SITE, TEMPLATE);
  const read = (file: string): string => files.get(file) ?? '';

  it('writes one HTML file per page, a 404 page and the files for machines', () => {
    expect([...files.keys()].sort()).toEqual([
      '.well-known/security.txt',
      '404.html',
      'api.html',
      'api.md',
      'fees.html',
      'fees.md',
      'index.html',
      'index.md',
      'llms.txt',
      'robots.txt',
      'sitemap.xml',
    ]);
  });

  it('puts the text and the head of each page into the template', () => {
    const html = read('index.html');

    expect(html).toContain('<body><header>Menu of /</header><main><h1 id="top">Start</h1>');
    expect(html).toContain('<title>Start &amp; go - Test docs</title>');
    expect(html).toContain('<meta name="description" content="The &quot;first&quot; page."/>');
    expect(html).toContain('<link rel="canonical" href="https://docs.example.test/"/>');
    expect(html).toContain('<meta property="og:image" content="https://docs.example.test/share.png"/>');
    expect(html).not.toContain('<!--page-');
  });

  it('holds back the first paint until the script ran, but only on a site that asks for it', () => {
    const template = TEMPLATE.replace('</body>', '<script type="module" src="/main.js"></script></body>');
    const scriptOf = (site: Site): string | undefined =>
      /<script[^>]*>/.exec(renderSite(site, template).get('index.html') ?? '')?.[0];

    expect(scriptOf(SITE)).toBe('<script type="module" src="/main.js">');
    expect(scriptOf({ ...SITE, scriptBlocksPaint: true })).toBe('<script type="module" blocking="render" src="/main.js">');
  });

  it('gives every page its own canonical address', () => {
    expect(read('fees.html')).toContain('<link rel="canonical" href="https://docs.example.test/fees"/>');
  });

  it('points to the Markdown copy, and makes one from the text when the page has none of its own', () => {
    expect(read('fees.html')).toContain('href="https://docs.example.test/fees.md" type="text/markdown"');
    expect(read('fees.md')).toBe('# Fees, as written\n');
    expect(read('index.md')).toBe('# Start\n\n[Fees](/fees#small)\n');
  });

  it('keeps the 404 page out of search engines and out of the sitemap', () => {
    expect(read('404.html')).toContain('<header>Menu of no page</header><main><p>Nothing</p></main>');
    expect(read('404.html')).toContain('<meta name="robots" content="noindex"/>');
    expect(read('404.html')).not.toContain('canonical');
    expect([...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map((match) => match[1])).toEqual([
      'https://docs.example.test/',
      'https://docs.example.test/fees',
      'https://docs.example.test/api',
    ]);
  });

  it('welcomes crawlers for search, AI answers and training', () => {
    expect(read('robots.txt')).toBe(
      [
        'User-agent: *',
        'Content-Signal: search=yes, ai-input=yes, ai-train=yes',
        'Allow: /',
        '',
        'Sitemap: https://docs.example.test/sitemap.xml',
        '',
      ].join('\n'),
    );
  });

  it('tells agents what zkpay is, what to watch for and where the pages are', () => {
    expect(read('llms.txt')).toBe(
      [
        '# Test docs',
        '',
        '> zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.',
        '',
        ...AGENT_NOTES.map((note) => `- ${note}`),
        '',
        '## Pages',
        '',
        '- [Start & go](https://docs.example.test/index.md): The "first" page.',
        '- [Fees](https://docs.example.test/fees.md): What it costs.',
        '- [API reference](https://docs.example.test/api.md): Every route.',
        '- [OpenAPI](https://api.example.test/openapi.json): Routes',
        '',
      ].join('\n'),
    );
  });

  it.each(['<!--page-head-->', '<!--page-body-->'])('refuses a template without %s', (slot) => {
    expect(() => renderSite(SITE, TEMPLATE.replace(slot, ''))).toThrow(slot);
  });
});

describe('brokenLinks', () => {
  it('accepts links to pages, headings and files that exist', () => {
    expect(brokenLinks(renderSite(SITE, TEMPLATE))).toEqual([]);
  });

  it('finds links to a page or a heading that is not there', () => {
    const files = new Map([
      ['index.html', '<a href="/nope">1</a><a href="/fees#gone">2</a><a href="#here">3</a>'],
      ['fees.html', '<h1 id="small">Fees</h1>'],
    ]);

    expect(brokenLinks(files)).toEqual([
      'index.html -> /nope',
      'index.html -> /fees#gone',
      'index.html -> #here',
    ]);
  });
});
