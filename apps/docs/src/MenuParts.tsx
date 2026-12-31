import type { ComponentProps } from 'react';

export const MENU_LINK_CLASSES =
  'flex min-h-11 items-center rounded-lg px-3 py-1.5 text-sm text-muted-foreground transition-[color,background-color] duration-150 ease-out hover:bg-accent hover:text-accent-foreground aria-[current]:bg-primary/10 aria-[current]:font-medium aria-[current]:text-primary contrast-more:aria-[current]:bg-secondary contrast-more:aria-[current]:text-foreground lg:min-h-8.5';

interface MenuListProps extends ComponentProps<'ul'> {
  readonly title: string;
}

export function MenuList({ title, ...list }: MenuListProps) {
  return (
    <nav aria-label={title} className="[nav+&]:mt-6">
      <p aria-hidden="true" className="px-3 pb-1.5 text-sm font-semibold text-foreground">
        {title}
      </p>
      <ul {...list} />
    </nav>
  );
}
