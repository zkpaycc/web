export const MENU_LINK_CLASSES =
  'flex min-h-11 items-center rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current]:bg-accent aria-[current]:font-medium aria-[current]:text-primary lg:min-h-8.5';

/** Screen readers get it as the name of the list below it. */
export function MenuTitle({ children }: { readonly children: string }) {
  return (
    <p aria-hidden="true" className="px-3 pb-1.5 text-sm font-semibold">
      {children}
    </p>
  );
}
