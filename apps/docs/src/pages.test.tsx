import { brokenLinks, renderSite } from '@zkpay/site';
import { describe, expect, it } from 'vitest';
import { readGuides } from './guides.ts';
import { site } from './pages.tsx';

const files = renderSite(site, '<head><!--page-head--></head><body><!--page-body--></body>');

function html(file: string): string {
  return files.get(file) ?? '';
}

describe('docs pages', () => {
  it('has a page for every guide, the API reference and a missing page', () => {
    expect([...files.keys()].filter((file) => file.endsWith('.html')).sort()).toEqual(
      [
        '404.html',
        'api.html',
        ...readGuides().map(({ path }) => (path === '/' ? 'index.html' : `${path.slice(1)}.html`)),
      ].sort(),
    );
  });

  it('has the text of a guide in its HTML, so nobody needs JavaScript to read it', () => {
    expect(html('webhooks.html')).toContain('zkpay posts a signed event to your server');
    expect(html('api.html')).toContain('<noscript>');
  });

  it('gives every page one main heading and a description', () => {
    for (const [file, content] of files) {
      if (!file.endsWith('.html')) continue;
      expect(content.match(/<h1/g), file).toHaveLength(1);
      if (file !== '404.html') expect(content, file).toMatch(/<meta name="description" content="[^"]{40,}/);
    }
  });

  it('marks the current page in the menu and links the logo to the front page', () => {
    expect(html('webhooks.html')).toContain('<a href="/webhooks" aria-current="page">Webhooks</a>');
    expect(html('webhooks.html').match(/aria-current/g)).toHaveLength(1);
    expect(html('webhooks.html')).toContain('<a class="zk-brand" href="/">');
  });

  it('serves each guide as the Markdown it was written in', () => {
    const webhooks = readGuides().find(({ slug }) => slug === 'webhooks');

    expect(files.get('webhooks.md')).toBe(webhooks?.markdown);
    expect(files.has('api.md')).toBe(false);
  });

  it('links only to pages and headings that exist', () => {
    expect(brokenLinks(files)).toEqual([]);
  });
});
