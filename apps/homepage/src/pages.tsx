import type { ReactElement } from 'react';
import { DESCRIPTION, markdownPage, staticTextPage, type Page, type Site } from '@zkpay/site';
import { Container } from './Container.tsx';
import { Demo } from './Demo.tsx';
import { Fees, FeesOpening } from './Fees.tsx';
import { Home } from './Home.tsx';
import { Networks, NetworksOpening } from './Networks.tsx';
import { SiteLayout } from './SiteLayout.tsx';
import { readPage } from './content.ts';
import { API_URL, DOCS_URL } from './links.ts';
import { renderSecurityTxt } from './security-txt.ts';

function toRead(text: ReactElement): ReactElement {
  return <Container className="py-10 sm:py-14 lg:py-20">{text}</Container>;
}

function pageFrom(name: string): Page {
  const { title, description, markdown, ...html } = readPage(name);
  return { path: `/${name}`, title, description, markdown, content: toRead(markdownPage(html)) };
}

export const site: Site = {
  url: 'https://zkpay.cc',
  name: 'zkpay',
  Layout: SiteLayout,
  scriptBlocksPaint: true,
  pages: [
    {
      path: '/',
      title: 'Get paid in crypto, straight to your own wallet',
      description: `${DESCRIPTION} The fee is 0.5%.`,
      content: <Home />,
    },
    {
      path: '/demo',
      title: 'Live demo',
      description: 'Buy something in a small test shop, pay with test coins, and watch what the shop sees at the same time.',
      content: <Demo />,
    },
    {
      path: '/fees',
      title: 'Fees',
      description: 'zkpay costs 0.5% of each payment and nothing else. See what you get in numbers and who pays the network fees.',
      content: toRead(staticTextPage(<FeesOpening />, <Fees />)),
    },
    {
      path: '/networks',
      title: 'Networks and coins',
      description: 'The networks and coins you can take payments in, which of them are open today, and the smallest amount our bot forwards.',
      content: toRead(staticTextPage(<NetworksOpening />, <Networks />)),
    },
    ...['faq', 'security', 'support', 'terms', 'privacy'].map(pageFrom),
  ],
  notFound: {
    title: 'Page not found',
    content: toRead(
      staticTextPage(
        <h1>Page not found</h1>,
        <>
          <p>
            There is no page at this address. Start from <a href="/">the front page</a>, or look in{' '}
            <a href="/faq">the answers</a>.
          </p>
          <p>
            If you followed a link to a payment, it has to start with pay.zkpay.cc. Ask the person who sent it for the
            whole link.
          </p>
        </>,
      ),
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
      url: `${API_URL}/v2/openapi.json`,
      description: 'Every route and webhook event of the live API, for tools.',
    },
  ],
  textFiles: { '.well-known/security.txt': renderSecurityTxt(new Date()) },
};
