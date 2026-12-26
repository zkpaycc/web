import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { uiEn } from '@zkpay/i18n';
import { MenuButton, SiteMenu, type LayoutProps } from '@zkpay/site';
import { TextColumns } from '@zkpay/site/text-page';
import { ZkpayLogo } from '@zkpay/ui/brand/logo';
import { Badge } from '@zkpay/ui/components/badge';
import { TEXT_LINK_CLASSES } from '@zkpay/ui/components/link';
import { SkipLink } from '@zkpay/ui/components/skip-link';
import { UiProvider } from '@zkpay/ui/components/ui-provider';

interface MenuLink {
  readonly path: string;
  readonly title: string;
}

export interface MenuGroup {
  readonly title: string;
  readonly links: readonly MenuLink[];
}

interface DocsLayoutProps extends LayoutProps {
  readonly menu: readonly MenuGroup[];
}

const ZKPAY_LINKS: MenuGroup = {
  title: 'zkpay',
  links: [
    { path: 'https://zkpay.cc', title: 'zkpay.cc' },
    { path: 'https://app.zkpay.cc', title: 'Dashboard' },
    { path: 'https://github.com/zkpaycc', title: 'GitHub' },
    { path: 'https://zkpay.cc/support', title: 'Support' },
    { path: 'https://zkpay.cc/terms', title: 'Terms' },
    { path: 'https://zkpay.cc/privacy', title: 'Privacy' },
  ],
};

function MenuSection({ group, path }: { readonly group: MenuGroup; readonly path: string | undefined }) {
  return (
    <nav aria-label={group.title} className="not-first:mt-5">
      <p aria-hidden="true" className="px-3 pb-1.5 text-xs font-medium text-muted-foreground">
        {group.title}
      </p>
      <ul>
        {group.links.map((link) => (
          <li key={link.path}>
            <a
              href={link.path}
              aria-current={link.path === path ? 'page' : undefined}
              className="flex min-h-11 items-center rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-accent-foreground lg:min-h-9"
            >
              {link.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

interface TurnPageProps {
  readonly link: MenuLink;
  readonly children: ReactNode;
  readonly className?: string;
}

function TurnPage({ link, children, className = '' }: TurnPageProps) {
  return (
    <a href={link.path} className={`flex flex-col gap-1 rounded-xl border bg-card p-4 hover:bg-accent ${className}`}>
      <span className="flex items-center gap-1.5 text-sm text-muted-foreground">{children}</span>
      <span className="font-medium">{link.title}</span>
    </a>
  );
}

function PageFooter({ menu, path }: { readonly menu: readonly MenuGroup[]; readonly path: string }) {
  const links = menu.flatMap((group) => group.links);
  const index = links.findIndex((link) => link.path === path);
  const previous = links[index - 1];
  const next = links[index + 1];
  return (
    <footer className="max-w-3xl">
      <nav aria-label="Previous and next page" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {previous === undefined ? null : (
          <TurnPage link={previous}>
            <ArrowLeftIcon className="size-4" /> Previous
          </TurnPage>
        )}
        {next === undefined ? null : (
          <TurnPage link={next} className="sm:col-start-2 sm:items-end sm:text-end">
            Next <ArrowRightIcon className="size-4" />
          </TurnPage>
        )}
      </nav>
      <p className="mt-6 text-sm text-muted-foreground">
        For your coding agent:{' '}
        <a
          href={path === '/' ? '/index.md' : `${path}.md`}
          className={TEXT_LINK_CLASSES}
        >
          this page as Markdown
        </a>
      </p>
    </footer>
  );
}

export function DocsLayout({ menu, path, children }: DocsLayoutProps) {
  return (
    <UiProvider strings={uiEn}>
      <SkipLink targetId="content" />
      <div className="[--window-margin:max(0px,calc((100vw-84rem)/2))] lg:grid lg:grid-cols-[calc(var(--window-margin)+17rem)_minmax(0,1fr)]">
        <header className="@container sticky top-0 z-40 flex min-h-16 items-center justify-between gap-4 border-b bg-card px-4 py-2 lg:block lg:h-dvh lg:overflow-y-auto lg:border-e lg:border-b-0 lg:py-5 lg:ps-[calc(var(--window-margin)+1.25rem)] lg:pe-5">
          <a href="/" className="flex min-h-11 items-center gap-2.5 rounded-xs lg:px-3">
            <ZkpayLogo /> <Badge className="@max-[14rem]:hidden">Docs</Badge>
          </a>
          <MenuButton className="lg:hidden" />
          <SiteMenu className="lg:static lg:mt-6 lg:block lg:max-h-none lg:overflow-visible lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
            {[...menu, ZKPAY_LINKS].map((group) => (
              <MenuSection key={group.title} group={group} path={path} />
            ))}
          </SiteMenu>
        </header>
        <main id="content" className="w-full max-w-[67rem] min-w-0 px-4 py-8 sm:px-8 lg:px-10 lg:py-12">
          {children}
          {path === undefined ? null : (
            <div className="mt-16">
              <TextColumns>
                <PageFooter menu={menu} path={path} />
              </TextColumns>
            </div>
          )}
        </main>
      </div>
    </UiProvider>
  );
}
