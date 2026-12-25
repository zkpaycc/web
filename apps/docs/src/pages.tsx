import { AGENT_NOTES, type Page, type Site } from '@zkpay/site';
import { ApiReferenceIntro } from './ApiReference.tsx';
import { DocsLayout } from './DocsLayout.tsx';
import { readGuides } from './guides.ts';
import { OPENAPI_URL } from './openapi-url.ts';

const API_REFERENCE = { path: '/api', title: 'API reference' };

const guides = readGuides();
const menu = [...guides, API_REFERENCE];

const guidePages = guides.map(
  ({ path, title, description, markdown, html }): Page => ({
    path,
    title,
    description,
    markdown,
    body: (
      <DocsLayout menu={menu} path={path}>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </DocsLayout>
    ),
  }),
);

const apiReferencePage: Page = {
  ...API_REFERENCE,
  description: 'Every route and webhook event of the zkpay API, read from the live OpenAPI document.',
  markdown: `# API reference

Every route and webhook event of the zkpay API is in the OpenAPI document that the live API serves: ${OPENAPI_URL}

Read [API basics](/api-basics.md) first for keys, errors and limits.
`,
  body: (
    <DocsLayout menu={menu} path={API_REFERENCE.path}>
      <div id="api-reference">
        <ApiReferenceIntro url={OPENAPI_URL} />
        <noscript>
          <p>The list of routes needs JavaScript. The OpenAPI document has all of it.</p>
        </noscript>
      </div>
    </DocsLayout>
  ),
};

export const site: Site = {
  url: 'https://docs.zkpay.cc',
  name: 'zkpay docs',
  pages: [...guidePages, apiReferencePage],
  notFound: {
    title: 'Page not found',
    body: (
      <DocsLayout menu={menu}>
        <h1>Page not found</h1>
        <p>
          There is no page at this address. Start from the <a href="/">first guide</a>.
        </p>
      </DocsLayout>
    ),
  },
  llmsNotes: AGENT_NOTES,
  llmsLinks: [
    {
      title: 'OpenAPI document',
      url: 'https://api.zkpay.cc/v2/openapi.json',
      description: 'Every route and webhook event of the live API, for tools.',
    },
    {
      title: 'Payment id format and recovery',
      url: 'https://github.com/zkpaycc/spec',
      description: 'How to decode an id, compute its address and recover the money without zkpay.',
    },
  ],
};
