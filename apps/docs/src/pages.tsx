import type { ReactElement } from 'react';
import { markdownPage, staticTextPage, type LayoutProps, type Page, type Site } from '@zkpay/site';
import { ApiReferenceOpening, ReferencePlaceholder } from './ApiReference.tsx';
import { DocsLayout, type MenuGroup } from './DocsLayout.tsx';
import { readGuides, type Guide } from './guides.ts';
import { OPENAPI_URL } from './openapi-url.ts';

const API_REFERENCE = { path: '/api', title: 'API reference' };

const REFERENCE_SLUGS = ['api-basics', 'glossary'];

const isReference = ({ slug }: Guide): boolean => REFERENCE_SLUGS.includes(slug);

const guides = readGuides();
const menu: readonly MenuGroup[] = [
  { title: 'Guides', links: guides.filter((guide) => !isReference(guide)) },
  { title: 'Reference', links: [API_REFERENCE, ...guides.filter(isReference)] },
];

function Layout(props: LayoutProps): ReactElement {
  return <DocsLayout menu={menu} {...props} />;
}

const guidePages = guides.map(
  ({ path, title, description, markdown, ...html }): Page => ({
    path,
    title,
    description,
    markdown,
    content: markdownPage(html),
  }),
);

const apiReferencePage: Page = {
  ...API_REFERENCE,
  description: 'Every route and webhook event of the zkpay API, read from the live OpenAPI document.',
  markdown: `# API reference

Every route and webhook event of the zkpay API is in the OpenAPI document that the live API serves: ${OPENAPI_URL}

Read [API basics](/api-basics.md) first for keys, errors and limits.
`,
  content: (
    <div id="api-reference">
      {staticTextPage(
        <ApiReferenceOpening url={OPENAPI_URL} />,
        <>
          <noscript>
            <p>The list of routes needs JavaScript. The OpenAPI document has all of it.</p>
          </noscript>
          <ReferencePlaceholder />
        </>,
      )}
    </div>
  ),
};

export const site: Site = {
  url: 'https://docs.zkpay.cc',
  name: 'zkpay docs',
  Layout,
  pages: [...guidePages, apiReferencePage],
  notFound: {
    title: 'Page not found',
    content: staticTextPage(
      <h1>Page not found</h1>,
      <p>
        There is no page at this address. Start from the <a href="/">first guide</a>.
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
