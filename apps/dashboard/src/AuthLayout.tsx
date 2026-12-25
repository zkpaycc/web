import { AppFooter, SkipLink } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';

export function AuthLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="zk-dash-shell">
      <SkipLink />
      <main id="main-content" className="zk-auth-shell">
        {children}
      </main>
      <AppFooter />
    </div>
  );
}
