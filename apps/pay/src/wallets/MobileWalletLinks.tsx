import { buttonVariants } from '@zkpay/ui/components/button';
import { ButtonSkeleton, Skeleton } from '@zkpay/ui/components/skeleton';
import type { ResolvedWalletLink } from '@zkpay/wallets';
import { useText } from '../language.tsx';

const ROW_CLASSES = 'flex flex-wrap gap-2 *:flex-1 *:px-3';

interface MobileWalletLinksProps {
  readonly links: readonly ResolvedWalletLink[];
  readonly onSelect?: (link: ResolvedWalletLink) => void;
}

export function MobileWalletLinksPlaceholder({ links }: Pick<MobileWalletLinksProps, 'links'>) {
  const { wallet: text } = useText();
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 text-sm">
      <Skeleton className="w-fit font-medium">
        <span className="invisible">{text.openInAppHeading}</span>
      </Skeleton>
      <div className={ROW_CLASSES}>
        {links.map(({ id, name }) => (
          <ButtonSkeleton key={id}>
            <bdi dir="ltr">{name}</bdi>
          </ButtonSkeleton>
        ))}
      </div>
      <div>
        <Skeleton className="inline rounded-sm box-decoration-clone">
          <span className="invisible">{text.openInAppHint}</span>
        </Skeleton>
      </div>
    </div>
  );
}

export function MobileWalletLinks({ links, onSelect }: MobileWalletLinksProps) {
  const { wallet: text } = useText();

  return (
    <section
      aria-label={text.openInAppHeading}
      data-pay-control="true"
      className="flex flex-col gap-2.5"
    >
      <p className="text-sm font-medium text-foreground">{text.openInAppHeading}</p>
      <div className={ROW_CLASSES}>
        {links.map((link) => (
          <a
            key={link.id}
            href={link.href}
            rel="noopener noreferrer"
            onClick={() => {
              onSelect?.(link);
            }}
            className={buttonVariants({ variant: 'outline' })}
          >
            <bdi dir="ltr">{link.name}</bdi>
          </a>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{text.openInAppHint}</p>
    </section>
  );
}
