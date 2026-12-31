import { cn } from 'cn';
import { uiEn } from '@zkpay/i18n';
import { MenuButton, SiteMenu, ThemeButton, type LayoutProps } from '@zkpay/site';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { buttonVariants } from '@zkpay/ui/components/button';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { Container } from './parts/Container.tsx';
import {
  CREATE_PAYMENT_URL,
  DASHBOARD_URL,
  DOCS_URL,
  EXPLORER_URL,
  GITHUB_URL,
  SDK_URL,
} from './links.ts';

interface MenuLink {
  readonly href: string;
  readonly title: string;
}

const MENU: readonly MenuLink[] = [
  { href: '/demo', title: 'Live demo' },
  { href: DOCS_URL, title: 'Docs' },
  { href: '/networks', title: 'Networks' },
  { href: '/fees', title: 'Fees' },
  { href: '/security', title: 'Security' },
];

const FOOTER: readonly { readonly title: string; readonly links: readonly MenuLink[] }[] = [
  {
    title: 'Product',
    links: [
      { href: '/demo', title: 'Live demo' },
      { href: CREATE_PAYMENT_URL, title: 'Create a payment' },
      { href: DASHBOARD_URL, title: 'Dashboard' },
      { href: EXPLORER_URL, title: 'Explorer' },
      { href: '/fees', title: 'Fees' },
      { href: '/networks', title: 'Networks and coins' },
    ],
  },
  {
    title: 'Build',
    links: [
      { href: DOCS_URL, title: 'Docs' },
      { href: `${DOCS_URL}/api`, title: 'API reference' },
      { href: `${DOCS_URL}/agents`, title: 'AI agents' },
      { href: SDK_URL, title: 'SDK on npm' },
      { href: GITHUB_URL, title: 'GitHub' },
    ],
  },
  {
    title: 'Help and legal',
    links: [
      { href: '/security', title: 'Security' },
      { href: '/faq', title: 'Questions and answers' },
      { href: '/support', title: 'Support' },
      { href: '/terms', title: 'Terms' },
      { href: '/privacy', title: 'Privacy' },
    ],
  },
];

function SiteHeader({ path }: { readonly path: string | undefined }) {
  const isHome = path === '/';
  // The front page has its own main button right below, and only one of them should stand out.
  const variant = isHome ? 'outline' : 'default';
  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b backdrop-blur-md transition-[background-color,border-color,box-shadow] duration-200 ease-out contrast-more:border-border contrast-more:bg-card',
        isHome ? 'header-on-scroll bg-background/80' : 'border-border bg-card/90',
      )}
    >
      <Container className="flex min-h-18 items-center gap-3 lg:gap-6">
        <a href="/" className="me-auto flex min-h-11 items-center rounded-xs lg:me-0">
          <ZkpayLogo className="h-5 w-auto lg:h-6" />
        </a>
        <SiteMenu className="lg:static lg:me-auto lg:block lg:max-h-none lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
          <nav aria-label="Main">
            <ul role="list" className="flex flex-col lg:flex-row lg:gap-1">
              {MENU.map(({ href, title }) => (
                <li key={href}>
                  <a
                    href={href}
                    aria-current={href === path ? 'page' : undefined}
                    className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-[color,background-color] duration-150 ease-out hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground"
                  >
                    {title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
          <a
            href={DASHBOARD_URL}
            className="mt-2 flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground lg:hidden"
          >
            Dashboard
          </a>
          <a href={CREATE_PAYMENT_URL} className={cn(buttonVariants(), 'mt-2 flex sm:hidden')}>
            Create a test payment
          </a>
        </SiteMenu>
        <ThemeButton />
        <MenuButton className="lg:hidden" />
        <a
          href={DASHBOARD_URL}
          className="hidden min-h-11 items-center px-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground lg:inline-flex"
        >
          Dashboard
        </a>
        <a href={CREATE_PAYMENT_URL} className={cn(buttonVariants({ variant, size: 'sm' }), 'hidden min-h-10 px-4 sm:inline-flex')}>
          Create a test payment
        </a>
      </Container>
    </header>
  );
}

function SiteFooter() {
  return (
    <footer className="border-t bg-card text-sm text-muted-foreground">
      <Container className="grid grid-cols-1 gap-x-16 gap-y-10 py-14 lg:grid-cols-[4fr_7fr]">
        <div className="max-w-md space-y-4">
          <ZkpayLogo className="text-foreground" />
          <p className="leading-relaxed text-pretty">
            Software for taking crypto payments. Nobody from zkpay and none of our sites asks for your seed phrase or
            private key.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
          {FOOTER.map(({ title, links }) => (
            <nav key={title} aria-label={title} className="min-w-0">
              <p aria-hidden="true" className="mb-2 font-semibold text-foreground">
                {title}
              </p>
              <ul role="list">
                {links.map((link) => (
                  <li key={link.href}>
                    <a
                      href={link.href}
                      className="inline-flex min-h-11 min-w-11 items-center rounded-xs underline-offset-4 transition-colors hover:text-foreground hover:underline lg:min-h-9"
                    >
                      {link.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </Container>
    </footer>
  );
}

export function SiteLayout({ path, children }: LayoutProps) {
  return (
    <UiProvider strings={uiEn}>
      <SkipLink targetId="content" />
      <div className={cn('flex min-h-dvh flex-col', path === '/' && 'bg-hero-surface bg-size-[100%_64rem] bg-no-repeat')}>
        <SiteHeader path={path} />
        <main id="content" className="grow">
          {children}
        </main>
        <SiteFooter />
      </div>
    </UiProvider>
  );
}
