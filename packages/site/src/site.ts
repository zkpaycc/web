import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DESCRIPTION } from './agents.ts';
import { toMarkdown } from './markdown.ts';

export interface PageText {
  readonly title: string;
  readonly description: string;
  /** Everything inside `<body>`, with the page's own text in `<main>`. */
  readonly body: ReactElement;
}

export interface Page extends PageText {
  readonly path: string;
  /** The Markdown copy. Left out, it is made from `<main>`. `null` is for a page that has none. */
  readonly markdown?: string | null;
}

export interface SiteLink {
  readonly title: string;
  readonly url: string;
  readonly description: string;
}

export interface Site {
  readonly url: string;
  readonly name: string;
  readonly pages: readonly Page[];
  readonly notFound: PageText;
  /** Facts that an agent needs before it reads a page. */
  readonly llmsNotes: readonly string[];
  readonly llmsLinks: readonly SiteLink[];
}

const HEAD_SLOT = '<!--page-head-->';
const BODY_SLOT = '<!--page-body-->';

function fileStem(pagePath: string): string {
  return pagePath === '/' ? 'index' : pagePath.slice(1);
}

function markdownUrl(site: Site, page: Page): string {
  return `${site.url}/${fileStem(page.path)}.md`;
}

function link(rel: string, href: string, type?: string): ReactElement {
  return createElement('link', { rel, href, type });
}

function meta(name: string, content: string): ReactElement {
  return createElement('meta', { name, content });
}

function openGraph(property: string, content: string): ReactElement {
  return createElement('meta', { property: `og:${property}`, content });
}

function headTags(site: Site, page: PageText | Page): ReactElement[] {
  const title = createElement('title', null, `${page.title} - ${site.name}`);
  if (!('path' in page)) return [title, meta('robots', 'noindex')];

  const url = `${site.url}${page.path}`;
  return [
    title,
    meta('description', page.description),
    link('canonical', url),
    ...(page.markdown === null ? [] : [link('alternate', markdownUrl(site, page), 'text/markdown')]),
    openGraph('type', 'website'),
    openGraph('site_name', site.name),
    openGraph('title', page.title),
    openGraph('description', page.description),
    openGraph('url', url),
    openGraph('image', `${site.url}/share.png`),
    openGraph('image:width', '1200'),
    openGraph('image:height', '630'),
    openGraph('image:alt', 'zkpay'),
    meta('twitter:card', 'summary_large_image'),
  ];
}

export function renderPage(site: Site, page: PageText | Page, template: string): string {
  for (const slot of [HEAD_SLOT, BODY_SLOT]) {
    if (!template.includes(slot)) throw new Error(`The template has no ${slot}`);
  }
  return template
    .replace(HEAD_SLOT, () => headTags(site, page).map((tag) => renderToStaticMarkup(tag)).join('\n    '))
    .replace(BODY_SLOT, () => renderToStaticMarkup(page.body));
}

function markdownCopy({ path, body, markdown }: Page): string | null {
  if (markdown !== undefined) return markdown;
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(renderToStaticMarkup(body))?.[1];
  if (main === undefined) throw new Error(`${path} has no <main>`);
  return toMarkdown(main);
}

function robotsTxt(site: Site): string {
  return [
    'User-agent: *',
    'Content-Signal: search=yes, ai-input=yes, ai-train=yes',
    'Allow: /',
    '',
    `Sitemap: ${site.url}/sitemap.xml`,
    '',
  ].join('\n');
}

function sitemapXml(site: Site): string {
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...site.pages.map(({ path }) => `  <url><loc>${site.url}${path}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
}

function llmsTxt(site: Site): string {
  const pages = site.pages
    .filter((page) => page.markdown !== null)
    .map((page) => ({ ...page, url: markdownUrl(site, page) }));
  return [
    `# ${site.name}`,
    '',
    `> ${DESCRIPTION}`,
    '',
    ...site.llmsNotes.map((note) => `- ${note}`),
    '',
    '## Pages',
    '',
    ...[...pages, ...site.llmsLinks].map(
      ({ title, url, description }) => `- [${title}](${url}): ${description}`,
    ),
    '',
  ].join('\n');
}

/** Every file of the site by name, except scripts, styles and icons. */
export function renderSite(site: Site, template: string): Map<string, string> {
  const files = new Map([
    ['404.html', renderPage(site, site.notFound, template)],
    ['robots.txt', robotsTxt(site)],
    ['sitemap.xml', sitemapXml(site)],
    ['llms.txt', llmsTxt(site)],
  ]);
  for (const page of site.pages) {
    files.set(`${fileStem(page.path)}.html`, renderPage(site, page, template));
    const markdown = markdownCopy(page);
    if (markdown !== null) files.set(`${fileStem(page.path)}.md`, markdown);
  }
  return files;
}

/** Links between the pages that lead nowhere, as `from.html -> /to#heading`. */
export function brokenLinks(files: ReadonlyMap<string, string>): string[] {
  const pages = [...files].filter(([file]) => file.endsWith('.html'));
  return pages.flatMap(([file, html]) =>
    [...html.matchAll(/<a [^>]*?href="([/#][^"]*)"/g)]
      .map((match) => match[1] ?? '')
      .filter((href) => {
        const [target = '', heading] = href.split('#');
        const content = target === '' ? html : (files.get(target.slice(1)) ?? files.get(`${fileStem(target)}.html`));
        return content === undefined || (heading !== undefined && !content.includes(`id="${heading}"`));
      })
      .map((href) => `${file} -> ${href}`),
  );
}
