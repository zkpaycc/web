import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { Badge } from '@zkpay/ui/components/badge';
import { Button } from '@zkpay/ui/components/button';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@zkpay/ui/components/sheet';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { focusTarget } from '@zkpay/ui/lib/focus-target';
import { ArrowLeftRightIcon, MenuIcon } from 'lucide-react';
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react';
import { useAccount } from '../account/account.ts';
import { UnsavedKeysPanel } from '../account/unsaved-keys.tsx';
import { shortAddress } from '../accounts.ts';
import { AppLink } from '../components/AppLink.tsx';
import { Code } from '../components/values.tsx';
import { useIsDesktop } from '../hooks/use-media-query.ts';
import { useLocation } from '../router.ts';
import { ChangeNotice } from './ChangeNotice.tsx';
import { Navigation } from './Navigation.tsx';
import { SignOutButton } from './SignOutButton.tsx';

export interface ShellProps {
  readonly onSignOut: () => void;
  readonly children: ReactNode;
}

export function Shell({ onSignOut, children }: ShellProps): ReactElement {
  const { merchant, session } = useAccount();
  const { testMode } = useLocation();
  const isDesktop = useIsDesktop();
  const [menuOpen, setMenuOpen] = useState(false);
  const main = useFocusOnNewPage();

  const closeMenu = (): void => {
    setMenuOpen(false);
  };

  const initial = (merchant.display_name.trim()[0] ?? 'Z').toUpperCase();

  const sidebarFooter = (
    <div className="mt-auto flex flex-col gap-2 border-t pt-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-muted text-xs font-semibold text-foreground"
          >
            {initial}
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-medium">{merchant.display_name}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Code className="text-xs">{shortAddress(session.address)}</Code>
              <span>({merchant.role})</span>
            </span>
          </div>
        </div>
        <DisplaySettings />
      </div>
      <SignOutButton onSignOut={onSignOut} />
    </div>
  );

  const modeSwitcher = (
    <AppLink
      to="home"
      testMode={!testMode}
      buttonVariant="outline"
      buttonSize="sm"
      className="w-full justify-between"
      onClick={closeMenu}
    >
      <span>{testMode ? 'Switch to live' : 'Switch to test mode'}</span>
      <ArrowLeftRightIcon className="size-3.5 text-muted-foreground" />
    </AppLink>
  );

  const testRibbon = testMode ? (
    <header className="border-b border-warning/30 bg-warning-subtle px-4 py-2 text-center text-xs font-medium text-warning contrast-more:border-warning">
      Test mode: testnet data only. Switch to live when you accept real payments.
    </header>
  ) : null;

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />

      {isDesktop ? null : (
        <div
          role="region"
          aria-label="Navigation bar"
          className="sticky top-0 z-30 flex h-14 items-center justify-between gap-1.5 border-b bg-card px-2 md:hidden"
        >
          <div className="flex min-w-0 items-center gap-1.5">
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>
                <MenuIcon className="size-5" />
              </SheetTrigger>
              <SheetContent className="p-4">
                <div className="flex items-center gap-2.5 pe-10 pb-3">
                  <SheetTitle className="flex items-center gap-2">
                    <ZkpayLogo />
                  </SheetTitle>
                  <Badge variant={testMode ? 'warning' : 'success'}>
                    {testMode ? 'TEST' : 'LIVE'}
                  </Badge>
                </div>
                <div className="pb-3">{modeSwitcher}</div>
                <Navigation onNavigate={closeMenu} />
                {sidebarFooter}
              </SheetContent>
            </Sheet>
            <AppLink to="home" className="inline-flex min-h-11 items-center rounded-md">
              <ZkpayLogo className="h-6 w-auto" />
            </AppLink>
            <Badge variant={testMode ? 'warning' : 'success'}>{testMode ? 'TEST' : 'LIVE'}</Badge>
          </div>
          <DisplaySettings />
        </div>
      )}

      <div className="flex flex-1">
        {isDesktop ? (
          <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-e bg-card p-3.5 md:flex lg:w-64">
            <div className="flex items-center justify-between gap-2 pb-2.5">
              <AppLink to="home" className="inline-flex min-h-9 items-center rounded-md">
                <ZkpayLogo />
              </AppLink>
              <Badge variant={testMode ? 'warning' : 'success'}>{testMode ? 'TEST' : 'LIVE'}</Badge>
            </div>
            <div className="pb-2.5">{modeSwitcher}</div>
            <Navigation />
            {sidebarFooter}
          </aside>
        ) : null}

        <div className="flex min-w-0 flex-1 flex-col">
          {testRibbon}
          <main
            id="main-content"
            ref={main}
            className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 outline-none sm:px-6 sm:py-8"
          >
            <UnsavedKeysPanel />
            <ChangeNotice />
            {children}
          </main>
          <AppFooter className="max-w-6xl" />
        </div>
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
    focusTarget(main.current);
    window.scrollTo(0, 0);
  }, [page]);
  return main;
}
