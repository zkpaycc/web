import type { ReactElement } from 'react';
import type { LayoutProps } from '@zkpay/site';
import { ZkpayLogo } from '@zkpay/ui';

interface MenuLink {
  readonly path: string;
  readonly title: string;
}

export interface DocsLayoutProps extends LayoutProps {
  readonly menu: readonly MenuLink[];
}

export function DocsLayout({ menu, path, children }: DocsLayoutProps): ReactElement {
  return (
    <div className="docs-shell">
      <a className="zk-skip-link" href="#content">
        Skip to content
      </a>
      <header className="docs-sidebar">
        <a className="zk-brand" href="/">
          <ZkpayLogo />
          <span className="zk-brand__tag">Docs</span>
        </a>
        <button type="button" className="site-menu-button" popoverTarget="menu">
          Menu
        </button>
        <div className="docs-menu site-menu" id="menu" popover="auto">
          <nav aria-label="Docs">
            {menu.map((link) => (
              <a key={link.path} href={link.path} aria-current={link.path === path ? 'page' : undefined}>
                {link.title}
              </a>
            ))}
          </nav>
          <nav aria-label="zkpay">
            <a href="https://app.zkpay.cc">Dashboard</a>
            <a href="https://github.com/zkpaycc">GitHub</a>
            <a href="https://zkpay.cc/support">Support</a>
            <a href="https://zkpay.cc/terms">Terms</a>
            <a href="https://zkpay.cc/privacy">Privacy</a>
          </nav>
        </div>
      </header>
      <main id="content" className="docs-content site-prose">
        {children}
      </main>
    </div>
  );
}
