import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import type { ReactElement, ReactNode } from 'react';
import { UnsavedKeysPanel } from '../account/unsaved-keys.tsx';

export function EntryLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-dvh flex-col bg-background bg-ambient-surface bg-size-[100%_44rem] bg-no-repeat text-foreground">
      <SkipLink />
      <header className="bg-transparent">
        <div className="mx-auto flex min-h-16 w-full max-w-lg items-center justify-between gap-3 px-4 sm:px-6">
          <span className="flex items-center gap-2.5">
            <ZkpayLogo className="h-5 w-auto sm:h-6" />
            <span aria-hidden="true" className="h-4 w-px bg-border" />
            <span className="text-sm font-medium text-muted-foreground">Dashboard</span>
          </span>
          <DisplaySettings />
        </div>
      </header>
      <main
        id="main-content"
        className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-5 px-4 py-8 outline-none sm:px-6 sm:py-12"
      >
        <UnsavedKeysPanel />
        {children}
      </main>
      <AppFooter className="max-w-lg" />
    </div>
  );
}
