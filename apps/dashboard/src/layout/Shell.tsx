import { AppFooter, SkipLink, ZkpayLogo } from '@zkpay/ui';
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { useAccount } from '../account/account.ts';
import { UnsavedKeysPanel } from '../account/unsaved-keys.tsx';
import { shortAddress } from '../accounts.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Code } from '../components/values.tsx';
import { useLocation } from '../router.ts';
import { ChangeNotice } from './ChangeNotice.tsx';
import { Navigation } from './Navigation.tsx';
import { SignOutButton } from './SignOutButton.tsx';
import { ThemeButton } from './ThemeButton.tsx';

export interface ShellProps {
  readonly onSignOut: () => void;
  readonly children: ReactNode;
}

export function Shell({ onSignOut, children }: ShellProps): ReactElement {
  const { merchant, session } = useAccount();
  const { testMode } = useLocation();
  const main = useFocusOnNewPage();
  return (
    <div className="zk-dash-shell">
      <SkipLink />
      {testMode ? (
        <header className="zk-dash-test-ribbon">
          Test mode: testnet data only. Switch to live when you accept real payments.
        </header>
      ) : null}
      <div className="zk-dash-body">
        <aside className="zk-dash-sidebar">
          <div className="zk-row zk-row--between">
            <ZkpayLogo />
            <span className={`zk-badge zk-badge--${testMode ? 'testnet' : 'success'}`}>
              {testMode ? 'TEST' : 'LIVE'}
            </span>
          </div>
          <AppLink to="home" testMode={!testMode} buttonVariant="secondary">
            {testMode ? 'Switch to live' : 'Switch to test mode'}
          </AppLink>
          <Navigation />
          <div className="zk-dash-sidebar__foot">
            <div className="zk-row zk-row--between">
              <div className="zk-stack zk-stack--xs">
                <strong className="zk-text-sm">{merchant.display_name ?? 'Merchant'}</strong>
                <span className="zk-field__hint">
                  <Code>{shortAddress(session.address)}</Code> ({merchant.role})
                </span>
              </div>
              <ThemeButton />
            </div>
            <SignOutButton onSignOut={onSignOut} />
          </div>
        </aside>
        <main id="main-content" ref={main} tabIndex={-1} className="zk-dash-main zk-stack zk-stack--lg">
          <UnsavedKeysPanel />
          <ChangeNotice />
          {children}
        </main>
        <AppFooter />
      </div>
    </div>
  );
}

function useFocusOnNewPage(): React.RefObject<HTMLElement | null> {
  const { name, id, testMode } = useLocation();
  const page = `${String(testMode)} ${name} ${id}`;
  const main = useRef<HTMLElement>(null);
  const shown = useRef(page);
  useEffect(() => {
    if (shown.current === page) return;
    shown.current = page;
    // Focus alone centres a page that is taller than the window, with its top out of sight.
    main.current?.focus({ preventScroll: true });
    main.current?.scrollIntoView();
  }, [page]);
  return main;
}
