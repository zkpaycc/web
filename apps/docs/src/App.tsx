import type { ReactElement } from 'react';
import { ZkpayLogo } from '@zkpay/ui';
import { ApiReference } from './ApiReference.tsx';
import type { Guide } from './guide.ts';

const API_REFERENCE_PATH = '/api';

export interface DocsAppProps {
  readonly guides: readonly Guide[];
  readonly pathname: string;
  readonly openApiUrl: string;
}

function normalizePath(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function PageContent({ guides, pathname, openApiUrl }: DocsAppProps): ReactElement {
  if (pathname === API_REFERENCE_PATH) return <ApiReference url={openApiUrl} />;
  const guide = guides.find((candidate) => candidate.path === pathname);
  if (guide !== undefined) return <div dangerouslySetInnerHTML={{ __html: guide.html }} />;
  return (
    <>
      <h1>Page not found</h1>
      <p>
        Nothing lives at this address. Start from the <a href="/">first page</a>.
      </p>
    </>
  );
}

export function DocsApp(props: DocsAppProps): ReactElement {
  const pathname = normalizePath(props.pathname);
  const links = [
    ...props.guides.map(({ path, title }) => ({ path, title })),
    { path: API_REFERENCE_PATH, title: 'API reference' },
  ];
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
        <nav aria-label="Docs">
          {links.map((link) => (
            <a key={link.path} href={link.path} aria-current={link.path === pathname ? 'page' : undefined}>
              {link.title}
            </a>
          ))}
        </nav>
        <nav aria-label="zkpay">
          <a href="https://app.zkpay.cc">Dashboard</a>
          <a href="https://github.com/zkpaycc">GitHub</a>
        </nav>
      </header>
      <main id="content" className="docs-content">
        <PageContent {...props} pathname={pathname} />
      </main>
    </div>
  );
}
