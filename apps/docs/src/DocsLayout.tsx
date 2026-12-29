import { cn } from 'cn';
import { ArrowLeftIcon, ArrowRightIcon, SearchIcon } from 'lucide-react';
import { uiEn } from '@zkpay/i18n';
import { MenuButton, SiteMenu, ThemeButton, type LayoutProps } from '@zkpay/site';
import { TextColumns } from '@zkpay/site/text-page';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { Badge } from '@zkpay/ui/components/badge';
import { buttonVariants } from '@zkpay/ui/components/button';
import { Skeleton } from '@zkpay/ui/components/skeleton';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider } from '@zkpay/ui/components/ui-provider';
import { MENU_LINK_CLASSES, MenuTitle } from './MenuParts.tsx';
import { API_MENU_ID, API_PATH } from './paths.ts';

const DASHBOARD_URL = 'https://app.zkpay.cc';
const SOURCE_URL = 'https://github.com/zkpaycc/web/edit/main/apps/docs';

export interface MenuLink {
  readonly path: string;
  readonly title: string;
  /** Where the page is written, from the folder of this app. */
  readonly source?: string | undefined;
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

/** `listenForSearch` makes it work. Without JavaScript nobody sees it. */
function SearchButton() {
  return (
    <button
      type="button"
      data-slot="search-button"
      aria-label="Search the docs"
      aria-keyshortcuts="/ Meta+K Control+K"
      className={cn(
        buttonVariants({ variant: 'outline' }),
        'text-muted-foreground max-md:size-11 max-md:p-0 md:w-72 md:justify-start xl:w-96 noscript:hidden',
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
    { title: 'Guides', href: '/', isCurrent: path !== undefined && path !== API_PATH },
    { title: 'API reference', href: API_PATH, isCurrent: path === API_PATH },
  ];
  return (
    <nav aria-label="Parts of the docs" className={className}>
      {parts.map(({ title, href, isCurrent }) => (
        <a
          key={href}
          href={href}
          aria-current={isCurrent ? 'true' : undefined}
          className={cn('flex items-center text-sm font-medium text-muted-foreground hover:text-foreground', linkClassName)}
        >
          {title}
        </a>
      ))}
    </nav>
  );
}

function DocsHeader({ path }: { readonly path: string | undefined }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      <div className="mx-auto flex min-h-16 max-w-[90rem] items-center gap-2 px-4 lg:gap-6 lg:px-8">
        <a href="/" className="@container me-auto flex min-h-11 grow items-center gap-2.5 rounded-xs lg:me-0 lg:w-58 lg:grow-0">
          <ZkpayLogo /> <Badge className="@max-[9rem]:hidden">Docs</Badge>
        </a>
        <PartsOfTheDocs
          path={path}
          className="me-auto hidden gap-5 lg:flex"
          linkClassName="h-16 border-y-2 border-transparent px-1 aria-[current]:border-b-primary aria-[current]:text-foreground"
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
    <nav aria-label={group.title} className="[nav+&]:mt-6">
      <MenuTitle>{group.title}</MenuTitle>
      <ul>
        {group.links.map((link) => (
          <li key={link.path}>
            <a href={link.path} aria-current={link.path === path ? 'page' : undefined} className={MENU_LINK_CLASSES}>
              {link.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Stands in for the routes until the API document is there. */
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
    <SiteMenu className="lg:sticky lg:top-16 lg:block lg:h-[calc(100dvh-4rem)] lg:max-h-none lg:w-68 lg:shrink-0 lg:self-start lg:rounded-none lg:border-0 lg:border-e lg:bg-transparent lg:py-8 lg:ps-5 lg:pe-4 lg:shadow-none">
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
        'flex flex-col gap-1 rounded-xl border bg-card p-4 hover:border-primary',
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

function PageEnd({ menu, path }: { readonly menu: readonly MenuGroup[]; readonly path: string | undefined }) {
  const links = menu.flatMap((group) => group.links);
  const index = links.findIndex((link) => link.path === path);
  const current = links[index];
  const previous = links[index - 1];
  const next = current === undefined ? undefined : links[index + 1];
  return (
    <footer className="mt-16 max-w-3xl">
      {previous === undefined && next === undefined ? null : (
        <nav aria-label="Previous and next page" className="mb-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {previous === undefined ? null : <TurnPage link={previous} isNext={false} />}
          {next === undefined ? null : <TurnPage link={next} isNext />}
        </nav>
      )}
      <div className="flex flex-wrap items-center gap-x-5 border-t pt-4 text-sm text-muted-foreground">
        {current?.source === undefined ? null : (
          <a
            href={`${SOURCE_URL}/${current.source}`}
            className="me-auto flex min-h-11 items-center underline-offset-4 hover:text-foreground hover:underline"
          >
            Edit this page
          </a>
        )}
        {FOOTER_LINKS.map((link) => (
          <a
            key={link.path}
            href={link.path}
            className="flex min-h-11 min-w-11 items-center underline-offset-4 hover:text-foreground hover:underline"
          >
            {link.title}
          </a>
        ))}
      </div>
    </footer>
  );
}

export function DocsLayout({ menu, path, children }: DocsLayoutProps) {
  return (
    <UiProvider strings={uiEn}>
      <SkipLink targetId="content" />
      <DocsHeader path={path} />
      <div className="mx-auto max-w-[90rem] lg:flex lg:px-3">
        <DocsMenu menu={menu} path={path} />
        <main id="content" className="min-w-0 grow px-4 py-8 sm:px-8 lg:px-12 lg:py-10">
          {children}
          {path === API_PATH ? (
            <PageEnd menu={menu} path={path} />
          ) : (
            <TextColumns>
              <PageEnd menu={menu} path={path} />
            </TextColumns>
          )}
        </main>
      </div>
    </UiProvider>
  );
}
