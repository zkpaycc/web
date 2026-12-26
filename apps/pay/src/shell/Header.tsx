import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { Link } from '@zkpay/ui/components/link';
import { lazy } from 'react';
import { usePayEnvironment } from '../environment.ts';
import { useText } from '../language.tsx';
import type { PayRoute } from '../router.ts';
import { LoadBoundary } from './LoadBoundary.tsx';

const Settings = lazy(() => import('./Settings.tsx'));

const TAB_CLASSES =
  'inline-flex min-h-11 items-center rounded-lg px-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground sm:px-3 sm:aria-[current=page]:bg-secondary';

function Navigation({ route }: { readonly route: PayRoute['kind'] }) {
  const { pages: text } = useText();
  const { href } = usePayEnvironment();
  return (
    <nav aria-label={text.navigation} className="-ms-1.5 flex flex-wrap items-center sm:-ms-3">
      <Link href={href('/x')} aria-current={route === 'create' ? undefined : 'page'} className={TAB_CLASSES}>
        {text.explorer}
      </Link>
      <Link href={href('/new')} aria-current={route === 'create' ? 'page' : undefined} className={TAB_CLASSES}>
        {text.createLink}
      </Link>
    </nav>
  );
}

/** A payer gets no way to leave the checkout by accident, so there the logo is no link. */
export function Header({ route }: { readonly route: PayRoute['kind'] }) {
  const { href } = usePayEnvironment();
  const isCheckout = route === 'pay' || route === 'unsupported_order';
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex min-h-16 w-full max-w-4xl flex-wrap items-center px-4 sm:px-6">
        {isCheckout ? (
          <ZkpayLogo />
        ) : (
          <>
            <Link href={href('/x')} className="me-2.5 inline-flex min-h-11 items-center rounded-md sm:me-9">
              <ZkpayLogo />
            </Link>
            <Navigation route={route} />
          </>
        )}
        <div className="ms-auto -me-3 size-11">
          <LoadBoundary loading={null} failed={null}>
            <Settings />
          </LoadBoundary>
        </div>
      </div>
    </header>
  );
}
