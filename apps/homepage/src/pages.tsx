import type { ReactElement, ReactNode } from 'react';
import { DESCRIPTION, type Page, type Site } from '@zkpay/site';
import { Fees } from './Fees.tsx';
import { Home } from './Home.tsx';
import { Networks } from './Networks.tsx';
import { SiteLayout } from './SiteLayout.tsx';
import { readPage } from './content.ts';
import { DOCS_URL } from './links.ts';
import { renderSecurityTxt } from './security-txt.ts';

function Prose({ children }: { readonly children: ReactNode }): ReactElement {
  return <div className="home-container home-text site-prose">{children}</div>;
}

function markdownPage(name: string): Page {
  const { html, ...text } = readPage(name);
  return {
    path: `/${name}`,
    ...text,
    content: (
      <Prose>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </Prose>
    ),
  };
}

export const site: Site = {
  url: 'https://zkpay.cc',
  name: 'zkpay',
  Layout: SiteLayout,
  pages: [
    {
      path: '/',
      title: 'Get paid in crypto, straight to your own wallet',
      description: `${DESCRIPTION} The fee is 0.5%.`,
      content: <Home />,
    },
    {
      path: '/fees',
      title: 'Fees',
      description: 'zkpay costs 0.5% of each payment and nothing else. See what you get in numbers and who pays the network fees.',
      content: (
        <Prose>
          <Fees />
        </Prose>
      ),
    },
    {
      path: '/networks',
      title: 'Networks and coins',
      description: 'The networks and coins you can take payments in, which of them are open today, and the smallest amount our bot forwards.',
      content: (
        <Prose>
          <Networks />
        </Prose>
      ),
    },
    ...['faq', 'security', 'support', 'terms', 'privacy'].map(markdownPage),
  ],
  notFound: {
    title: 'Page not found',
    content: (
      <Prose>
        <h1>Page not found</h1>
        <p>
          There is no page at this address. Start from <a href="/">the front page</a>, or look in{' '}
          <a href="/faq">the answers</a>.
        </p>
        <p>
          If you followed a link to a payment, it has to start with pay.zkpay.cc. Ask the person who sent it for the
          whole link.
        </p>
      </Prose>
    ),
  },
  llmsLinks: [
    {
      title: 'Developer docs',
      url: `${DOCS_URL}/llms.txt`,
      description: 'Guides for creating payments, webhooks, the API and recovery. Read this before you write code.',
    },
    {
      title: 'OpenAPI document',
      url: 'https://api.zkpay.cc/v2/openapi.json',
      description: 'Every route and webhook event of the live API, for tools.',
    },
  ],
  textFiles: { '.well-known/security.txt': renderSecurityTxt(new Date()) },
};
