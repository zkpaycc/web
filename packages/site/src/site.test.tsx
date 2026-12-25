import { describe, expect, it } from 'vitest';
import { brokenLinks, renderSite, type Site } from './site.ts';

const TEMPLATE =
  '<!doctype html><html><head><!--page-head--></head><body><!--page-body--></body></html>';

const SITE: Site = {
  url: 'https://docs.example.test',
  name: 'Test docs',
  pages: [
    {
      path: '/',
      title: 'Start & go',
      description: 'The "first" page.',
      body: (
        <>
          <header>Menu</header>
          <main>
            <h1 id="top">Start</h1>
            <a href="/fees#small">Fees</a>
          </main>
        </>
      ),
    },
    {
      path: '/fees',
      title: 'Fees',
      description: 'What it costs.',
      body: (
        <main>
          <h1 id="small">Fees</h1>
          <a href="/#top">Back</a>
        </main>
      ),
      markdown: '# Fees, as written\n',
    },
    {
      path: '/api',
      title: 'API reference',
      description: 'Every route.',
      body: <main>API</main>,
      markdown: null,
    },
  ],
  notFound: { title: 'Page not found', description: 'Nothing here.', body: <main>Nothing</main> },
  llmsNotes: ['Amounts are whole numbers.'],
  llmsLinks: [{ title: 'OpenAPI', url: 'https://api.example.test/openapi.json', description: 'Routes' }],
};

describe('renderSite', () => {
  const files = renderSite(SITE, TEMPLATE);
  const read = (file: string): string => files.get(file) ?? '';

  it('writes one HTML file per page, a 404 page and the files for machines', () => {
    expect([...files.keys()].sort()).toEqual([
      '404.html',
      'api.html',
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

    expect(html).toContain('<body><header>Menu</header><main><h1 id="top">Start</h1>');
    expect(html).toContain('<title>Start &amp; go - Test docs</title>');
    expect(html).toContain('<meta name="description" content="The &quot;first&quot; page."/>');
    expect(html).toContain('<link rel="canonical" href="https://docs.example.test/"/>');
    expect(html).toContain('<meta property="og:image" content="https://docs.example.test/share.png"/>');
    expect(html).not.toContain('<!--page-');
  });

  it('gives every page its own canonical address', () => {
    expect(read('fees.html')).toContain('<link rel="canonical" href="https://docs.example.test/fees"/>');
  });

  it('points to the Markdown copy, and makes one from <main> when the page has none of its own', () => {
    expect(read('fees.html')).toContain('href="https://docs.example.test/fees.md" type="text/markdown"');
    expect(read('fees.md')).toBe('# Fees, as written\n');
    expect(read('index.md')).toBe('# Start\n\n[Fees](/fees#small)\n');
    expect(read('api.html')).not.toContain('text/markdown');
  });

  it('keeps the 404 page out of search engines and out of the sitemap', () => {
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
        '- Amounts are whole numbers.',
        '',
        '## Pages',
        '',
        '- [Start & go](https://docs.example.test/index.md): The "first" page.',
        '- [Fees](https://docs.example.test/fees.md): What it costs.',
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
