import { buttonVariants } from '@zkpay/ui/components/button';
import type { ResolvedWalletLink } from '@zkpay/wallets';
import { cn } from 'cn';
import { ArrowUpRightIcon, WalletIcon } from 'lucide-react';
import { useText } from '../language.tsx';

interface MobileWalletLinksProps {
  readonly links: readonly ResolvedWalletLink[];
}

export function MobileWalletLinks({ links }: MobileWalletLinksProps) {
  const { wallet: text } = useText();
  if (links.length === 0) return null;

  return (
    <section
      aria-label={text.openInAppHeading}
      data-pay-control="true"
      className="flex flex-col gap-2.5"
    >
      <p className="text-sm font-medium text-foreground">{text.openInAppHeading}</p>
      <div className="grid grid-cols-1 gap-2">
        {links.map((link) => (
          <a
            key={link.id}
            href={link.href}
            rel="noopener noreferrer"
            className={cn(
              buttonVariants({ variant: 'outline', size: 'lg' }),
              'w-full justify-between shadow-surface',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <WalletIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <bdi dir="ltr" className="truncate">{link.name}</bdi>
            </span>
            <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
          </a>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{text.openInAppHint}</p>
    </section>
  );
}
