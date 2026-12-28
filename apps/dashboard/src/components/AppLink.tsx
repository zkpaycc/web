import { buttonVariants, type ButtonProps } from '@zkpay/ui/components/button';
import { Link, STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import { cn } from 'cn';
import type { MouseEvent, ReactElement, ReactNode } from 'react';
import { hrefOf, useLocation, type Target } from '../router.ts';

export interface AppLinkProps extends Target {
  readonly children: ReactNode;
  readonly current?: boolean;
  readonly buttonVariant?: ButtonProps['variant'];
  readonly buttonSize?: ButtonProps['size'];
  readonly standalone?: boolean;
  readonly className?: string;
  readonly testMode?: boolean;
  readonly onClick?: ((event: MouseEvent<HTMLAnchorElement>) => void) | undefined;
}

export function AppLink({
  to,
  id,
  query,
  testMode,
  current = false,
  buttonVariant,
  buttonSize,
  standalone,
  className,
  children,
  onClick,
}: AppLinkProps): ReactElement {
  const { testMode: isTestOn } = useLocation();
  const target = { to, ...(id === undefined ? {} : { id }), ...(query === undefined ? {} : { query }) };
  const look =
    buttonVariant !== undefined
      ? cn(buttonVariants({ variant: buttonVariant, size: buttonSize }), className)
      : standalone === true
        ? cn(STANDALONE_LINK_CLASSES, className)
        : className;
  return (
    <Link
      href={hrefOf(target, testMode ?? isTestOn)}
      aria-current={current ? 'page' : undefined}
      standalone={buttonVariant === undefined && look === undefined ? standalone : undefined}
      className={look}
      onClick={onClick}
    >
      {children}
    </Link>
  );
}
