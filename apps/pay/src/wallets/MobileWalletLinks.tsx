import { buttonVariants } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import type { ResolvedWalletLink } from '@zkpay/wallets';
import { cn } from 'cn';
import { ArrowUpRightIcon, WalletIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function MobileWalletLinksPlaceholder({ count }: { readonly count: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5">
      <Skeleton className="h-5 w-40 rounded-md" />
      <div className="grid grid-cols-1 gap-2">
        {Array.from({ length: count }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-4 w-64 max-w-full rounded-md" />
    </div>
  );
}

interface MobileWalletLinksProps {
  readonly links: readonly ResolvedWalletLink[];
  readonly onSelect?: (link: ResolvedWalletLink) => void;
}

export function MobileWalletLinks({ links, onSelect }: MobileWalletLinksProps) {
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
            onClick={() => {
              onSelect?.(link);
            }}
            className={cn(
              buttonVariants({ variant: 'outline', size: 'lg' }),
              'w-full justify-between bg-card shadow-surface hover:bg-accent/70',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <WalletIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <bdi dir="ltr" className="truncate font-medium">{link.name}</bdi>
            </span>
            <ArrowUpRightIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground rtl:-scale-x-100" />
          </a>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{text.openInAppHint}</p>
    </section>
  );
}
