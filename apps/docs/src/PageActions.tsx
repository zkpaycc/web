import { cn } from 'cn';
import { CheckIcon, CopyIcon, FileTextIcon } from 'lucide-react';
import { buttonVariants } from '@zkpay/ui/components/button';
import { markdownPath } from './paths.ts';

/** `listenForPageCopies` makes the button work. Without JavaScript nobody sees it. */
export function PageActions({ path }: { readonly path: string }) {
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      <button
        type="button"
        data-slot="copy-page"
        className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'group/copy noscript:hidden')}
      >
        <CopyIcon className="group-data-copied/copy:hidden" />
        <CheckIcon className="hidden text-success group-data-copied/copy:block" />
        <span>Copy page</span>
      </button>
      <a href={markdownPath(path)} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <FileTextIcon />
        View as Markdown
      </a>
    </div>
  );
}
