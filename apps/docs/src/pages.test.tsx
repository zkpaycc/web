// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { listNetworks } from '@zkpay/registry';
import { AGENT_NOTES, brokenLinks, renderSite } from '@zkpay/site';
import { describe, expect, it } from 'vitest';
import { apiAnchors } from './generated-api.ts';
import { readGuides } from './guides.ts';
import { OPENAPI_URL } from './openapi-url.ts';
import { site } from './pages.tsx';

const files = renderSite(site, '<head><!--page-head--></head><body><!--page-body--></body>');

function html(file: string): string {
  return files.get(file) ?? '';
}

function documentOf(file: string): Document {
  return new DOMParser().parseFromString(html(file), 'text/html');
}

describe('docs pages', () => {
  it('has a front page, a page for every guide, the API reference and a missing page', () => {
    expect([...files.keys()].filter((file) => file.endsWith('.html')).sort()).toEqual(
      [
        '404.html',
        'api.html',
        'index.html',
        ...readGuides().map(({ slug }) => `${slug}.html`),
      ].sort(),
    );
  });

  it('has the text of a guide in its HTML, so nobody needs JavaScript to read it', () => {
    expect(html('webhooks.html')).toContain('zkpay posts a signed event to your server');
  });

  it('says that the API reference needs JavaScript, and not that it is loading', () => {
    expect(html('api.html')).toMatch(/<noscript>.*needs JavaScript/);
    expect(html('api.html')).not.toContain('Loading');
  });

  it('says on the front page which networks are open, until a mainnet is', () => {
    const mainnets = listNetworks({ status: 'active' }).filter(({ testnet }) => !testnet);

    expect(mainnets, 'The front page still says that only testnets are open').toEqual([]);
    expect(html('index.html')).toContain('Only testnets are open today');
  });

  it('leads from each guide to the pages next to it in the menu, and from the start page to all of them', () => {
    const linksIn = (page: string, selector: string): (string | null)[] =>
      [...documentOf(page).querySelectorAll(`${selector} a`)].map((link) => link.getAttribute('href'));
    const fileOf = (path: string | null): string => (path === '/' ? 'index.html' : `${String(path).slice(1)}.html`);
    const menu = linksIn('index.html', '[data-slot="menu"] ul');

    expect(menu).toEqual(site.pages.map(({ path }) => path));
    expect(menu.map((path) => linksIn(fileOf(path), 'nav[aria-label="Previous and next page"]'))).toEqual(
      menu.map((path, index) => (path === '/' ? [] : menu.filter((_other, at) => Math.abs(at - index) === 1))),
    );
  });

  it('offers to edit a guide where it is written', () => {
    const links = [...documentOf('webhooks.html').querySelectorAll('footer a')];
    const edit = links.find(({ textContent }) => textContent === 'Edit this page')?.getAttribute('href') ?? '';
    const file = edit.replace('https://github.com/zkpaycc/web/edit/main/', '');

    expect(fs.existsSync(path.join(import.meta.dirname, '../../..', file)), edit).toBe(true);
  });

  it('gives every page one main heading and a description', () => {
    for (const [file, content] of files) {
      if (!file.endsWith('.html')) continue;
      expect(content.match(/<h1/g), file).toHaveLength(1);
      if (file !== '404.html') expect(content, file).toMatch(/<meta name="description" content="[^"]{40,}/);
    }
  });

  it('marks the current page in the menu and links the logo to the front page', () => {
    const page = documentOf('webhooks.html');
    const current = [...page.querySelectorAll('[aria-current="page"]')];

    expect(current.map((link) => [link.getAttribute('href'), link.textContent])).toEqual([
      ['/webhooks', 'Receive webhooks'],
    ]);
    expect(page.querySelector('header a')?.getAttribute('href')).toBe('/');
  });

  it.each(['terms', 'privacy', 'support'])('links to the %s page of zkpay.cc from every page', (policy) => {
    for (const [file, content] of files) {
      if (file.endsWith('.html')) expect(content, file).toContain(`href="https://zkpay.cc/${policy}"`);
    }
  });

  it('serves each guide as the Markdown it was written in', () => {
    const webhooks = readGuides().find(({ slug }) => slug === 'webhooks');

    expect(files.get('webhooks.md')).toBe(webhooks?.markdown);
  });

  it('sends a machine that asks for the API reference to the OpenAPI document', () => {
    expect(files.get('api.md')).toContain(OPENAPI_URL);
  });

  it('gives agents every guide, the API document and the mistakes to avoid', () => {
    const llms = files.get('llms.txt') ?? '';
    const copies = ['index', ...readGuides().map(({ slug }) => slug)].map((page) => `https://docs.zkpay.cc/${page}.md`);

    for (const expected of [...copies, ...AGENT_NOTES, OPENAPI_URL]) expect(llms).toContain(expected);
  });

  it('links only to pages, headings, routes and events that exist', () => {
    const drawnInTheBrowser = new Set(apiAnchors());

    expect(brokenLinks(files).filter((link) => !drawnInTheBrowser.has(link.split(' -> ')[1] ?? ''))).toEqual([]);
  });
});
