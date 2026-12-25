import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { focusTarget } from '@zkpay/ui/lib/focus-target';

function SkipLink({ targetId = 'main-content' }: { readonly targetId?: string }) {
  const strings = useUiStrings();
  return (
    <a
      data-slot="skip-link"
      href={`#${targetId}`}
      onClick={(event) => {
        const target = document.getElementById(targetId);
        if (target === null) return;
        // Following the link would replace the fragment, where the pay app keeps its screen.
        event.preventDefault();
        focusTarget(target);
        target.scrollIntoView();
      }}
      className="sr-only rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:inset-s-3 focus:top-3 focus:z-50 focus:px-4 focus:py-3"
    >
      {strings.skipToContent}
    </a>
  );
}

export { SkipLink };
