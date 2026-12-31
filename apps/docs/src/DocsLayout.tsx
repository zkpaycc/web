import { cn } from 'cn';
import { ArrowLeftIcon, ArrowRightIcon, SearchIcon } from 'lucide-react';
import { uiEn } from '@zkpay/i18n';
import { MenuButton, SiteMenu, ThemeButton, type LayoutProps } from '@zkpay/site';
import { TextColumns } from '@zkpay/site/text-page';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { MENU_LINK_CLASSES, MenuList } from './MenuParts.tsx';
import { API_MENU_ID, API_PATH, OVERVIEW_PATH } from './paths.ts';

const DASHBOARD_URL = 'https://app.zkpay.cc';
const EDIT_URL = 'https://github.com/zkpaycc/web/edit/main/apps/docs';

interface MenuLink {
  readonly path: string;
  readonly title: string;
  readonly sourceFile?: string | undefined;
}

export interface MenuGroup {
  readonly title: string;
  readonly links: readonly MenuLink[];
}

interface DocsLayoutProps extends LayoutProps {
  readonly menu: readonly MenuGroup[];
}

const FOOTER_LINKS: readonly MenuLink[] = [
  { path: 'https://zkpay.cc', title: 'zkpay.cc' },
  { path: 'https://github.com/zkpaycc', title: 'GitHub' },
  { path: 'https://zkpay.cc/support', title: 'Support' },
  { path: 'https://zkpay.cc/terms', title: 'Terms' },
  { path: 'https://zkpay.cc/privacy', title: 'Privacy' },
];

const FOOTER_LINK_CLASSES =
  'flex min-h-11 items-center px-2.5 underline-offset-4 hover:text-foreground hover:underline';

/** `listenForSearch` handles the click, because the page is plain HTML. */
function SearchButton() {
  return (
    <button
      type="button"
      data-slot="search-button"
      aria-label="Search the docs"
      aria-keyshortcuts="/ Meta+K Control+K"
      className={cn(
        buttonVariants({ variant: 'outline' }),
        'bg-muted/40 text-muted-foreground hover:bg-accent max-md:size-11 max-md:p-0 md:w-72 md:justify-start lg:w-60 xl:w-96 noscript:hidden',
      )}
    >
      <SearchIcon />
      <span className="grow text-start font-normal max-md:hidden">Search the docs</span>
      <kbd className="rounded-sm border bg-background px-1.5 font-mono text-xs max-md:hidden">/</kbd>
    </button>
  );
}

function PartsOfTheDocs({ path, className, linkClassName }: { readonly path: string | undefined; readonly className: string; readonly linkClassName: string }) {
  const parts = [
    { title: 'Guides', href: OVERVIEW_PATH, isCurrent: path !== undefined && path !== API_PATH },
    { title: 'API reference', href: API_PATH, isCurrent: path === API_PATH },
  ];
  return (
    <nav aria-label="Parts of the docs" className={className}>
      {parts.map(({ title, href, isCurrent }) => (
        <a
          key={href}
          href={href}
          aria-current={isCurrent ? 'true' : undefined}
          className={cn('flex items-center text-sm font-medium whitespace-nowrap text-muted-foreground hover:text-foreground', linkClassName)}
        >
          {title}
        </a>
      ))}
    </nav>
  );
}

function DocsHeader({ path }: { readonly path: string | undefined }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card/90 backdrop-blur-md contrast-more:bg-card">
      <div className="mx-auto flex min-h-16 max-w-[90rem] items-center gap-2 px-4 lg:gap-6 lg:px-8">
        <a href={OVERVIEW_PATH} className="@container me-auto flex min-h-11 grow items-center gap-2.5 rounded-xs lg:me-0 lg:w-69 lg:grow-0">
          <ZkpayLogo className="h-5 w-auto lg:h-6" />
          <span aria-hidden="true" className="h-4 w-px bg-border @max-[9rem]:hidden" />
          <span className="text-sm font-medium text-muted-foreground @max-[9rem]:hidden">Docs</span>
        </a>
        <PartsOfTheDocs
          path={path}
          className="me-auto hidden gap-6 lg:flex"
          linkClassName="h-16 border-y-2 border-transparent aria-[current]:border-b-primary aria-[current]:text-foreground"
        />
        <SearchButton />
        <ThemeButton className="max-md:hidden" />
        <a href={DASHBOARD_URL} className={cn(buttonVariants({ size: 'sm' }), 'max-lg:hidden')}>
          Dashboard
        </a>
        <MenuButton className="lg:hidden" />
      </div>
    </header>
  );
}

function MenuSection({ group, path }: { readonly group: MenuGroup; readonly path: string | undefined }) {
  return (
    <MenuList title={group.title}>
      {group.links.map((link) => (
        <li key={link.path}>
          <a href={link.path} aria-current={link.path === path ? 'page' : undefined} className={MENU_LINK_CLASSES}>
            {link.title}
          </a>
        </li>
      ))}
    </MenuList>
  );
}

function ApiMenuPlaceholder() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 px-3 peer-not-empty:hidden noscript:hidden">
      {Array.from({ length: 12 }, (_, index) => (
        <Skeleton key={index} className="h-5 odd:w-3/4" />
      ))}
    </div>
  );
}

function DocsMenu({ menu, path }: Omit<DocsLayoutProps, 'children'>) {
  return (
    <SiteMenu className="lg:sticky lg:inset-x-auto lg:top-16 lg:block lg:h-[calc(100dvh-4rem)] lg:max-h-none lg:w-68 lg:shrink-0 lg:self-start lg:rounded-none lg:border-0 lg:border-e lg:bg-transparent lg:py-8 lg:ps-2 lg:pe-4 lg:shadow-none">
      <div className="mb-4 flex items-center gap-2 border-b pb-2 lg:hidden">
        <PartsOfTheDocs
          path={path}
          className="flex grow gap-1"
          linkClassName="min-h-11 rounded-lg px-3 aria-[current]:bg-accent aria-[current]:text-accent-foreground"
        />
        <ThemeButton className="md:hidden" />
      </div>
      {path === API_PATH ? (
        <>
          <div id={API_MENU_ID} className="peer" />
          <ApiMenuPlaceholder />
        </>
      ) : (
        menu.map((group) => <MenuSection key={group.title} group={group} path={path} />)
      )}
      <a href={DASHBOARD_URL} className={cn(buttonVariants(), 'mt-4 flex lg:hidden')}>
        Dashboard
      </a>
    </SiteMenu>
  );
}

function TurnPage({ link, isNext }: { readonly link: MenuLink; readonly isNext: boolean }) {
  return (
    <a
      href={link.path}
      className={cn(
        'flex flex-col gap-1 rounded-xl border bg-card p-4 shadow-surface transition-[border-color,box-shadow] duration-200 ease-out hover:border-primary/50 hover:shadow-stage',
        isNext && 'sm:col-start-2 sm:items-end sm:text-end',
      )}
    >
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {isNext ? null : <ArrowLeftIcon className="size-4" />}
        {isNext ? 'Next' : 'Previous'}
        {isNext ? <ArrowRightIcon className="size-4" /> : null}
      </span>
      <span className="font-medium">{link.title}</span>
    </a>
  );
}

interface PageEndProps {
  readonly menu: readonly MenuGroup[];
  readonly path: string | undefined;
  readonly className?: string;
}

function PageEnd({ menu, path, className }: PageEndProps) {
  const links = menu.flatMap((group) => group.links);
  const index = links.findIndex((link) => link.path === path);
  const current = links[index];
  const hasNeighbours = current !== undefined && path !== OVERVIEW_PATH;
  const previous = hasNeighbours ? links[index - 1] : undefined;
  const next = hasNeighbours ? links[index + 1] : undefined;
  return (
    <footer className={cn('mt-16', className)}>
      {previous === undefined && next === undefined ? null : (
        <nav aria-label="Previous and next page" className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {previous === undefined ? null : <TurnPage link={previous} isNext={false} />}
          {next === undefined ? null : <TurnPage link={next} isNext />}
        </nav>
      )}
      <div className="border-t pt-4">
        <div className="-mx-2.5 flex flex-wrap items-center text-sm text-muted-foreground">
          {current?.sourceFile === undefined ? null : (
            <a href={`${EDIT_URL}/${current.sourceFile}`} className={cn(FOOTER_LINK_CLASSES, 'me-auto')}>
              Edit this page
            </a>
          )}
          {FOOTER_LINKS.map((link) => (
            <a key={link.path} href={link.path} className={FOOTER_LINK_CLASSES}>
              {link.title}
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}

export function DocsLayout({ menu, path, children }: DocsLayoutProps) {
  return (
    <UiProvider strings={uiEn}>
      <SkipLink targetId="content" />
      <DocsHeader path={path} />
      <div className={path === OVERVIEW_PATH ? 'bg-hero-surface bg-size-[100%_40rem] bg-no-repeat' : undefined}>
        <div className="mx-auto max-w-[90rem] lg:flex lg:px-3">
          <DocsMenu menu={menu} path={path} />
          <main id="content" className="min-w-0 grow px-4 py-8 sm:px-8 lg:py-10 lg:ps-12 lg:pe-5">
            {children}
            {path === API_PATH || path === OVERVIEW_PATH ? (
              <PageEnd menu={menu} path={path} />
            ) : (
              <TextColumns>
                <PageEnd menu={menu} path={path} className="max-w-3xl" />
              </TextColumns>
            )}
          </main>
        </div>
      </div>
    </UiProvider>
  );
}
