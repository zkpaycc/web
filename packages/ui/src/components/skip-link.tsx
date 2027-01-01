import { useUiStrings } from '@zkpay/ui/components/ui-provider';
import { jumpTo } from '@zkpay/ui/lib/jump-to';

function SkipLink({ targetId = 'main-content' }: { readonly targetId?: string }) {
  const strings = useUiStrings();
  return (
    <a
      data-slot="skip-link"
      href={`#${targetId}`}
      onClick={(event) => {
        jumpTo(targetId, event);
      }}
      className="sr-only rounded-lg bg-primary text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:inset-s-3 focus:top-3 focus:z-50 focus:px-4 focus:py-3"
    >
      {strings.skipToContent}
    </a>
  );
}

export { SkipLink };
