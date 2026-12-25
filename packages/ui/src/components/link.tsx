import { ExternalLinkIcon } from 'lucide-react';
import type { ComponentProps, MouseEvent } from 'react';
import { useNavigate, useUiStrings } from '@zkpay/ui/components/ui-provider';

const TEXT_LINK_CLASSES =
  'rounded-xs font-medium text-primary underline decoration-1 underline-offset-4 hover:decoration-2';

function opensHere({ button, metaKey, ctrlKey, shiftKey, altKey }: MouseEvent): boolean {
  return button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey;
}

interface LinkProps extends ComponentProps<'a'> {
  readonly href: string;
}

/** A page of this app. `className` replaces the look of a text link, so a link can also look like a button. */
function Link({ href, className = TEXT_LINK_CLASSES, onClick, ...props }: LinkProps) {
  const navigate = useNavigate();
  return (
    <a
      data-slot="link"
      href={href}
      className={className}
      onClick={(event) => {
        onClick?.(event);
        if (navigate === undefined || event.defaultPrevented || !opensHere(event)) return;
        event.preventDefault();
        navigate(href);
      }}
      {...props}
    />
  );
}

/** Any other site, in a new tab. */
function ExternalLink({ className = TEXT_LINK_CLASSES, children, ...props }: LinkProps) {
  const strings = useUiStrings();
  return (
    <a data-slot="external-link" className={className} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
      <ExternalLinkIcon aria-hidden="true" className="ms-1 inline-block size-[0.9em] shrink-0 align-[-0.1em]" />
      <span className="sr-only select-none"> ({strings.opensInNewTab})</span>
    </a>
  );
}

export { ExternalLink, Link };
