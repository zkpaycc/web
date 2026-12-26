import { ExternalLink } from '@zkpay/ui/components/link';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { cn } from 'cn';
import type { ComponentProps } from 'react';

const LINK_CLASSES = 'inline-flex min-h-11 items-center rounded-md underline-offset-4 hover:text-foreground hover:underline';

function AppFooter({ className, ...props }: ComponentProps<'footer'>) {
  const { footer: strings } = useUiStrings();
  return (
    <footer
      data-slot="app-footer"
      className={cn(
        'mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-1 px-4 py-6 text-sm text-muted-foreground sm:px-6',
        className,
      )}
      {...props}
    >
      <p>{strings.seedPhrase}</p>
      <div className="flex flex-wrap gap-x-6">
        <ExternalLink href="https://zkpay.cc/terms" className={LINK_CLASSES}>
          {strings.terms}
        </ExternalLink>
        <ExternalLink href="https://zkpay.cc/privacy" className={LINK_CLASSES}>
          {strings.privacy}
        </ExternalLink>
        <ExternalLink href="https://zkpay.cc/support" className={LINK_CLASSES}>
          {strings.support}
        </ExternalLink>
      </div>
    </footer>
  );
}

export { AppFooter };
