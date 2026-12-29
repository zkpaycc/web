import type { ReactElement } from 'react';
import { markdownPage, staticTextPage, type LayoutProps, type Page, type Site } from '@zkpay/site';
import { ReferenceHead, ReferencePlaceholder } from './ApiReference.tsx';
import { DocsLayout, type MenuGroup } from './DocsLayout.tsx';
import { MENU_SECTIONS, readGuides } from './guides.ts';
import { OPENAPI_URL } from './openapi-url.ts';
import { Overview } from './Overview.tsx';
import { PageActions } from './PageActions.tsx';
import { API_PATH, OVERVIEW_PATH } from './paths.ts';

const overviewPage: Page = {
  path: OVERVIEW_PATH,
  title: 'Accept crypto payments',
  description: 'Guides and reference for zkpay: create a payment, show the checkout, verify the webhook, go live.',
  section: 'Get started',
  content: <Overview />,
};

const apiReferencePage: Page = {
  path: API_PATH,
  title: 'API reference',
  description: 'Every route and webhook event of the zkpay API, read from the live OpenAPI document.',
  section: 'Reference',
  markdown: `# API reference

Every route and webhook event of the zkpay API is in the OpenAPI document that the live API serves: ${OPENAPI_URL}

Start with [API basics](/api-basics.md) for keys, idempotency and rate limits.
`,
  content: (
    <div id="api-reference">
      <link rel="preload" as="fetch" crossOrigin="anonymous" href={OPENAPI_URL} />
      <ReferenceHead url={OPENAPI_URL} />
      <noscript>
        <p className="mt-10">The list of routes needs JavaScript. The OpenAPI document has all of it.</p>
      </noscript>
      <ReferencePlaceholder />
    </div>
  ),
};

const guidePages = readGuides().map(
  ({ path, title, description, section, markdown, ...html }): Page => ({
    path,
    title,
    description,
    section,
    markdown,
    content: markdownPage(html, { eyebrow: section, actions: <PageActions path={path} /> }),
  }),
);

const pagesIn = (section: string): Page[] =>
  [overviewPage, apiReferencePage, ...guidePages].filter((page) => page.section === section);

const pages = MENU_SECTIONS.flatMap(({ title }) => pagesIn(title));

const menu: readonly MenuGroup[] = MENU_SECTIONS.map(({ title }) => ({
  title,
  links: pagesIn(title).map((page) => ({
    path: page.path,
    title: page === overviewPage ? 'Overview' : page.title,
    sourceFile: guidePages.includes(page) ? `content${page.path}.md` : undefined,
  })),
}));

function Layout(props: LayoutProps): ReactElement {
  return <DocsLayout menu={menu} {...props} />;
}

export const site: Site = {
  url: 'https://docs.zkpay.cc',
  name: 'zkpay docs',
  Layout,
  scriptBlocksPaint: true,
  pages,
  notFound: {
    title: 'Page not found',
    content: staticTextPage(
      <h1>Page not found</h1>,
      <p>
        There is no page at this address. Search the docs, or start from the <a href="/">overview</a>.
      </p>,
    ),
  },
  llmsLinks: [
    {
      title: 'OpenAPI document',
      url: OPENAPI_URL,
      description: 'Every route and webhook event of the live API, for tools.',
    },
    {
      title: 'Payment id format and recovery',
      url: 'https://github.com/zkpaycc/spec',
      description: 'How to decode an id, compute its address and recover the money without zkpay.',
    },
  ],
};
