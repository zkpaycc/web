import { cn } from 'cn';
import { buttonVariants } from '@zkpay/ui/components/button';
import { ArrowRightIcon } from 'lucide-react';
import { DOCS_URL } from '../links.ts';

const SIZE_CLASSES = 'w-full px-6 sm:w-auto';

export function Actions({ showSecondary = false }: { readonly showSecondary?: boolean }) {
  return (
    <p className="not-prose flex flex-wrap items-center justify-center gap-3">
      <a href="/demo" className={cn(buttonVariants({ size: 'lg' }), 'group/cta', SIZE_CLASSES, 'shadow-surface')}>
        Try the live demo
        <ArrowRightIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 rtl:group-hover/cta:-translate-x-0.5"
        />
      </a>
      {showSecondary ? (
        <>
          {' '}
          <a href={DOCS_URL} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), SIZE_CLASSES)}>
            Read the docs
          </a>
        </>
      ) : null}
    </p>
  );
}
