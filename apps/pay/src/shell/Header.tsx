import { SUPPORTED_LOCALES, type SupportedLocale } from '@zkpay/i18n';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { DisplaySettings } from '@zkpay/ui/components/display-settings';
import { Link } from '@zkpay/ui/components/link';
import { usePayEnvironment } from '../environment.ts';
import { useLanguage, useText } from '../language.tsx';
import type { PayRoute } from '../router.ts';

/** Each in its own words, for a reader who doesn't know the language of the page. */
const LANGUAGE_NAMES: Readonly<Record<SupportedLocale, string>> = { en: 'English', ar: 'العربية' };

const TAB_CLASSES =
  'inline-flex min-h-11 items-center rounded-lg px-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:text-foreground sm:px-3 sm:aria-[current=page]:bg-secondary';

function Navigation({ route }: { readonly route: PayRoute['kind'] }) {
  const { pages: text } = useText();
  const { href } = usePayEnvironment();
  return (
    <nav aria-label={text.navigation} className="flex flex-wrap items-center">
      <Link href={href('/x')} aria-current={route === 'create' ? undefined : 'page'} className={TAB_CLASSES}>
        {text.explorer}
      </Link>
      <Link href={href('/new')} aria-current={route === 'create' ? 'page' : undefined} className={TAB_CLASSES}>
        {text.createLink}
      </Link>
    </nav>
  );
}

function Settings() {
  const { locale, choose, hasFailed, text } = useLanguage();
  return (
    <DisplaySettings
      language={{
        current: locale,
        choices: SUPPORTED_LOCALES.map((value) => ({ value, label: LANGUAGE_NAMES[value] })),
        onChange: choose,
        problem: hasFailed ? text.pages.languageFailed : undefined,
      }}
    />
  );
}

/** A payer gets no way to leave the checkout by accident, so there the logo is no link. */
export function Header({ route }: { readonly route: PayRoute['kind'] }) {
  const { href } = usePayEnvironment();
  const isCheckout = route === 'pay' || route === 'unsupported_order';
  return (
    <header className="border-b bg-card">
      <div className="mx-auto flex min-h-16 w-full max-w-4xl flex-wrap items-center gap-x-2 px-4 sm:gap-x-6 sm:px-6">
        {isCheckout ? (
          <ZkpayLogo />
        ) : (
          <>
            <Link href={href('/x')} className="inline-flex min-h-11 items-center rounded-md">
              <ZkpayLogo />
            </Link>
            <Navigation route={route} />
          </>
        )}
        <div className="-me-3 ms-auto">
          <Settings />
        </div>
      </div>
    </header>
  );
}
