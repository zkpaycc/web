import type { MouseEvent } from 'react';
import { useUiStrings } from '@zkpay/ui/components/ui-provider';

function SkipLink({ targetId = 'main-content' }: { readonly targetId?: string }) {
  const strings = useUiStrings();
  // Following the link would replace the fragment, where the pay app keeps its screen.
  const focusTarget = (event: MouseEvent): void => {
    const target = document.getElementById(targetId);
    if (target === null) return;
    event.preventDefault();
    if (!target.hasAttribute('tabindex')) {
      target.tabIndex = -1;
      target.addEventListener('blur', () => { target.removeAttribute('tabindex'); }, { once: true });
    }
    target.focus({ preventScroll: true });
    target.scrollIntoView();
  };
  return (
    <a
      data-slot="skip-link"
      href={`#${targetId}`}
      onClick={focusTarget}
      className="sr-only rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:inset-s-3 focus:top-3 focus:z-50 focus:px-4 focus:py-3"
    >
      {strings.skipToContent}
    </a>
  );
}

export { SkipLink };
