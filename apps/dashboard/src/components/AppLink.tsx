import { Link, type ButtonVariant } from '@zkpay/ui';
import type { ReactElement, ReactNode } from 'react';
import { hrefOf, openHref, useLocation, type Target } from '../router.ts';

export interface AppLinkProps extends Target {
  readonly children: ReactNode;
  readonly current?: boolean;
  readonly buttonVariant?: ButtonVariant;
  readonly className?: string;
  /** Left out, the link stays in the mode that is on. */
  readonly testMode?: boolean;
}

export function AppLink({
  to,
  id,
  query,
  testMode,
  children,
  ...look
}: AppLinkProps): ReactElement {
  const { testMode: isTestOn } = useLocation();
  const target = { to, ...(id === undefined ? {} : { id }), ...(query === undefined ? {} : { query }) };
  return (
    <Link href={hrefOf(target, testMode ?? isTestOn)} onNavigate={openHref} {...look}>
      {children}
    </Link>
  );
}
