import { cn } from 'cn';
import { ExternalLinkIcon } from 'lucide-react';
import type { ComponentProps, MouseEvent } from 'react';
import { useNavigate, useUiStrings } from '@zkpay/ui/components/ui-provider';

const TEXT_LINK_CLASSES =
  'rounded-xs font-medium text-primary underline decoration-1 underline-offset-4 hover:decoration-2';
/** For a link outside a sentence: a finger can hit it above and below its line too. */
const STANDALONE_LINK_CLASSES = cn(TEXT_LINK_CLASSES, 'relative inline-block after:absolute after:inset-x-0 after:-inset-y-3');

function opensHere({ button, metaKey, ctrlKey, shiftKey, altKey }: MouseEvent): boolean {
  return button === 0 && !metaKey && !ctrlKey && !shiftKey && !altKey;
}

interface LinkProps extends ComponentProps<'a'> {
  readonly href: string;
  readonly standalone?: boolean | undefined;
  /** Replaces the look of a text link, so a link can also look like a button. */
  readonly className?: string | undefined;
}

const lookOf = ({ className, standalone = false }: Pick<LinkProps, 'className' | 'standalone'>): string =>
  className ?? (standalone ? STANDALONE_LINK_CLASSES : TEXT_LINK_CLASSES);

function Link({ href, className, standalone, onClick, ...props }: LinkProps) {
  const navigate = useNavigate();
  return (
    <a
      data-slot="link"
      href={href}
      className={lookOf({ className, standalone })}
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

function ExternalLink({ className, standalone, children, ...props }: LinkProps) {
  const strings = useUiStrings();
  return (
    <a
      data-slot="external-link"
      className={lookOf({ className, standalone })}
      target="_blank"
      rel="noopener noreferrer"
      {...props}
    >
      {children}
      <ExternalLinkIcon className="ms-1 inline-block size-[0.9em] shrink-0 align-[-0.1em]" />
      <span className="sr-only select-none"> ({strings.opensInNewTab})</span>
    </a>
  );
}

export { ExternalLink, Link, STANDALONE_LINK_CLASSES, TEXT_LINK_CLASSES };
