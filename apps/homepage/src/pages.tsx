import type { ReactElement } from 'react';
import { DESCRIPTION, markdownPage, type Page, type Site } from '@zkpay/site';
import { Demo } from './Demo.tsx';
import { Faq } from './Faq.tsx';
import { Fees } from './Fees.tsx';
import { Home } from './Home.tsx';
import { Networks } from './Networks.tsx';
import { NotFound } from './NotFound.tsx';
import { Security } from './Security.tsx';
import { SiteLayout } from './SiteLayout.tsx';
import { Support } from './Support.tsx';
import { readPage } from './content.ts';
import { API_URL, DOCS_URL } from './links.ts';
import { Container } from './parts/Container.tsx';
import { PageHead } from './parts/PageHead.tsx';
import { renderSecurityTxt } from './security-txt.ts';

function pageFrom(name: string, title: string, content: ReactElement): Page {
  const { description, markdown } = readPage(name);
  return { path: `/${name}`, title, description, markdown, content };
}

function legalPage(name: string): Page {
  const { title, lead, text } = readPage(name);
  return pageFrom(
    name,
    title,
    <>
      <PageHead title={title} lead={lead} />
      <Container className="py-10 sm:py-14 lg:py-16">{markdownPage({ text })}</Container>
    </>,
  );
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
      content: <Fees />,
    },
    {
      path: '/networks',
      title: 'Networks and coins',
      description: 'The networks and coins you can take payments in, which of them are open today, and the smallest amount our bot forwards.',
      content: <Networks />,
    },
    pageFrom('faq', 'Questions and answers', <Faq />),
    pageFrom('security', 'Security', <Security />),
    pageFrom('support', 'Support', <Support />),
    legalPage('terms'),
    legalPage('privacy'),
  ],
  notFound: {
    title: 'Page not found',
    content: <NotFound />,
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
