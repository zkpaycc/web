import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { AppFooter } from '@zkpay/ui/components/app-footer';
import { Badge } from '@zkpay/ui/components/badge';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import type { ReactElement, ReactNode } from 'react';
import { UnsavedKeysPanel } from '../account/unsaved-keys.tsx';

export function EntryLayout({ children }: { readonly children: ReactNode }): ReactElement {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <SkipLink />
      <header className="border-b bg-card">
        <div className="mx-auto flex min-h-14 w-full max-w-lg items-center justify-between gap-3 px-4 sm:px-6">
          <span className="flex items-center gap-2.5">
            <ZkpayLogo />
            <Badge>Dashboard</Badge>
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
