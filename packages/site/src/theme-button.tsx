import { cn } from 'cn';
import { MoonIcon, SunIcon } from 'lucide-react';
import { buttonVariants } from '@zkpay/ui/components/button';

/** `listenForThemeSwitch` makes it work. Without JavaScript nobody sees it. */
export function ThemeButton({ className }: { readonly className?: string }) {
  return (
    <button
      type="button"
      data-slot="theme-button"
      aria-label="Switch between light and dark"
      className={cn(buttonVariants({ variant: 'ghost', size: 'icon' }), 'noscript:hidden', className)}
    >
      <SunIcon className="size-5 dark:hidden" />
      <MoonIcon className="hidden size-5 dark:block" />
    </button>
  );
}
