import { FileTextIcon } from 'lucide-react';
import { CopyButton } from '@zkpay/site';
import { buttonVariants } from '@zkpay/ui/components/button';

export function PageActions({ path }: { readonly path: string }) {
  return (
    <div className="mt-6 flex flex-wrap gap-2">
      <CopyButton slot="copy-page" label="Copy page" variant="outline" />
      <a href={`${path}.md`} className={buttonVariants({ variant: 'ghost', size: 'sm' })}>
        <FileTextIcon />
        View as Markdown
      </a>
    </div>
  );
}
