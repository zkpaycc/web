import { cn } from 'cn';
import { MenuIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonVariants } from '@zkpay/ui/components/button';

const MENU_ID = 'menu';

/** Opens the menu without a script. The class name hides it where the menu is part of the page. */
export function MenuButton({ className }: { readonly className: string }) {
  return (
    <button
      type="button"
      data-slot="menu-button"
      popoverTarget={MENU_ID}
      className={cn(buttonVariants({ variant: 'outline' }), className)}
    >
      <MenuIcon />
      Menu
    </button>
  );
}

interface SiteMenuProps {
  /** Says from which width on the menu is part of the page, and how it looks there. */
  readonly className: string;
  readonly children: ReactNode;
}

/** Below its header the menu keeps its distance in rem, because the header grows with the reader's letters. */
export function SiteMenu({ className, children }: SiteMenuProps) {
  return (
    <div
      id={MENU_ID}
      data-slot="menu"
      popover="auto"
      className={cn(
        'inset-x-4 top-[4.5rem] bottom-auto m-0 max-h-[calc(100dvh-5.5rem)] w-auto overflow-y-auto overscroll-contain rounded-xl border bg-popover p-2 text-popover-foreground shadow-lg backdrop:bg-overlay',
        className,
      )}
    >
      {children}
    </div>
  );
}
