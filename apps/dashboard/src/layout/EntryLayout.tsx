import { AppFooter, SkipLink, ZkpayLogo } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';
import { UnsavedKeysPanel } from '../account/unsaved-keys.tsx';
import { ThemeButton } from './ThemeButton.tsx';

/** The narrow page that is shown until an account is ready. */
export function EntryLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="zk-dash-shell">
      <SkipLink />
      <main id="main-content" className="zk-auth-shell">
        <div className="zk-auth-card zk-stack">
          <div className="zk-row zk-row--between">
            <span className="zk-brand">
              <ZkpayLogo />
              <span className="zk-brand__tag">Dashboard</span>
            </span>
            <ThemeButton />
          </div>
          <UnsavedKeysPanel />
          {children}
        </div>
      </main>
      <AppFooter />
    </div>
  );
}
