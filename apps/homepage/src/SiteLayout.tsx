import type { ReactElement } from 'react';
import type { LayoutProps } from '@zkpay/site';
import { ZkpayLogo } from '@zkpay/ui';
import {
  CREATE_PAYMENT_URL,
  DASHBOARD_URL,
  DOCS_URL,
  EXPLORER_URL,
  GITHUB_URL,
  SDK_URL,
} from './links.ts';

interface MenuLink {
  readonly href: string;
  readonly title: string;
}

const MENU: readonly MenuLink[] = [
  { href: DOCS_URL, title: 'Docs' },
  { href: '/fees', title: 'Fees' },
  { href: '/networks', title: 'Networks' },
  { href: '/faq', title: 'FAQ' },
  { href: '/security', title: 'Security' },
  { href: DASHBOARD_URL, title: 'Dashboard' },
];

const FOOTER: readonly { readonly title: string; readonly links: readonly MenuLink[] }[] = [
  {
    title: 'Product',
    links: [
      { href: CREATE_PAYMENT_URL, title: 'Create a payment' },
      { href: DASHBOARD_URL, title: 'Dashboard' },
      { href: EXPLORER_URL, title: 'Explorer' },
      { href: '/fees', title: 'Fees' },
      { href: '/networks', title: 'Networks and coins' },
    ],
  },
  {
    title: 'Build',
    links: [
      { href: DOCS_URL, title: 'Docs' },
      { href: `${DOCS_URL}/api`, title: 'API reference' },
      { href: `${DOCS_URL}/agents`, title: 'AI agents' },
      { href: SDK_URL, title: 'SDK on npm' },
      { href: GITHUB_URL, title: 'GitHub' },
    ],
  },
  {
    title: 'Help and legal',
    links: [
      { href: '/security', title: 'Security' },
      { href: '/faq', title: 'Questions and answers' },
      { href: '/support', title: 'Support' },
      { href: '/terms', title: 'Terms' },
      { href: '/privacy', title: 'Privacy' },
    ],
  },
];

export function SiteLayout({ path, children }: LayoutProps): ReactElement {
  return (
    <>
      <a className="zk-skip-link" href="#content">
        Skip to content
      </a>
      <header className="home-header">
        <div className="home-container home-header__bar">
          <a className="zk-brand" href="/">
            <ZkpayLogo />
          </a>
          <button type="button" className="site-menu-button" popoverTarget="menu">
            Menu
          </button>
          <nav className="home-menu site-menu" id="menu" popover="auto" aria-label="Main">
            {MENU.map(({ href, title }) => (
              <a key={href} href={href} aria-current={href === path ? 'page' : undefined}>
                {title}
              </a>
            ))}
          </nav>
          <a className="zk-btn zk-btn--primary home-header__action" href={CREATE_PAYMENT_URL}>
            Create a test payment
          </a>
        </div>
      </header>
      <main id="content">{children}</main>
      <footer className="home-footer">
        <div className="home-container home-footer__grid">
          <div className="home-footer__about">
            <ZkpayLogo />
            <p>
              Software for taking crypto payments. Nobody from zkpay and none of our sites asks for your seed phrase or
              private key.
            </p>
          </div>
          <div className="home-footer__links">
            {FOOTER.map(({ title, links }) => (
              <nav key={title} aria-label={title}>
                <p className="home-footer__title">{title}</p>
                <ul>
                  {links.map((link) => (
                    <li key={link.href}>
                      <a href={link.href}>{link.title}</a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
      </footer>
    </>
  );
}
