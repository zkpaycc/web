import { AGENT_NOTES, type Page, type Site } from '@zkpay/site';
import { ApiReference } from './ApiReference.tsx';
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
  markdown: null,
  body: (
    <DocsLayout menu={menu} path={API_REFERENCE.path}>
      <div id="api-reference">
        <ApiReference url={OPENAPI_URL} />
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
    description: 'There is no page at this address.',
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
      description: 'Every route, field and webhook event of the live API.',
    },
    {
      title: 'Payment id format and recovery',
      url: 'https://github.com/zkpaycc/spec',
      description: 'How to decode an id, compute its address and recover the money without zkpay.',
    },
  ],
};
