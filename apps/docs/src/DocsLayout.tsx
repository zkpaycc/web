import type { ReactElement, ReactNode } from 'react';
import { ZkpayLogo } from '@zkpay/ui';

export interface MenuLink {
  readonly path: string;
  readonly title: string;
}

export interface DocsLayoutProps {
  readonly menu: readonly MenuLink[];
  readonly path?: string;
  readonly children: ReactNode;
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
        <button type="button" className="docs-menu-button" popoverTarget="menu">
          Menu
        </button>
        <div className="docs-menu" id="menu" popover="auto">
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
          </nav>
        </div>
      </header>
      <main id="content" className="docs-content site-prose">
        {children}
      </main>
    </div>
  );
}
