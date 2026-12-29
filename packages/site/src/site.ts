import { createElement, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AGENT_NOTES, DESCRIPTION } from './agents.ts';
import { SHARE_HEIGHT, SHARE_WIDTH } from './share-picture.ts';
import { toMarkdown } from './to-markdown.ts';

export interface PageText {
  readonly title: string;
  readonly content: ReactElement;
}

export interface Page extends PageText {
  readonly path: string;
  readonly description: string;
  readonly section?: string;
  /** The Markdown copy. Left out, it is made from `content`. */
  readonly markdown?: string;
}

export interface PageCopy {
  readonly path: string;
  readonly title: string;
  readonly section: string;
  readonly markdown: string;
}

export interface SiteLink {
  readonly title: string;
  readonly url: string;
  readonly description: string;
}

export interface LayoutProps {
  /** The page that the layout is around, unless that is the 404 page. */
  readonly path: string | undefined;
  readonly children: ReactNode;
}

export interface Site {
  readonly url: string;
  readonly name: string;
  /** Draws everything inside `<body>`. */
  readonly Layout: ComponentType<LayoutProps>;
  readonly pages: readonly Page[];
  readonly notFound: PageText;
  readonly scriptBlocksPaint?: boolean;
  readonly llmsLinks: readonly SiteLink[];
  /** Other files by name, such as `.well-known/security.txt`. */
  readonly textFiles?: Readonly<Record<string, string>>;
}

const HEAD_SLOT = '<!--page-head-->';
const BODY_SLOT = '<!--page-body-->';
const SCRIPT_TAG = '<script type="module"';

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
    link('alternate', markdownUrl(site, page), 'text/markdown'),
    openGraph('type', 'website'),
    openGraph('site_name', site.name),
    openGraph('title', page.title),
    openGraph('description', page.description),
    openGraph('url', url),
    openGraph('image', `${site.url}/share.png`),
    openGraph('image:width', String(SHARE_WIDTH)),
    openGraph('image:height', String(SHARE_HEIGHT)),
    openGraph('image:alt', 'zkpay'),
    meta('twitter:card', 'summary_large_image'),
  ];
}

function renderPage(site: Site, page: PageText | Page, template: string): string {
  for (const slot of [HEAD_SLOT, BODY_SLOT]) {
    if (!template.includes(slot)) throw new Error(`The template has no ${slot}`);
  }
  const path = 'path' in page ? page.path : undefined;
  const body = createElement(site.Layout, { path, children: page.content });
  return template
    .replace(SCRIPT_TAG, site.scriptBlocksPaint === true ? `${SCRIPT_TAG} blocking="render"` : SCRIPT_TAG)
    .replace(HEAD_SLOT, () => headTags(site, page).map((tag) => renderToStaticMarkup(tag)).join('\n    '))
    .replace(BODY_SLOT, () => renderToStaticMarkup(body));
}

function markdownCopy({ content, markdown }: Page): string {
  return markdown ?? toMarkdown(renderToStaticMarkup(content));
}

export function pageCopies(site: Site): PageCopy[] {
  return site.pages.map((page) => ({
    path: page.path,
    title: page.title,
    section: page.section ?? '',
    markdown: markdownCopy(page),
  }));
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
  const pages = site.pages.map((page) => ({ ...page, url: markdownUrl(site, page) }));
  return [
    `# ${site.name}`,
    '',
    `> ${DESCRIPTION}`,
    '',
    ...AGENT_NOTES.map((note) => `- ${note}`),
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
    ...Object.entries(site.textFiles ?? {}),
  ]);
  for (const page of site.pages) {
    files.set(`${fileStem(page.path)}.html`, renderPage(site, page, template));
    files.set(`${fileStem(page.path)}.md`, markdownCopy(page));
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
