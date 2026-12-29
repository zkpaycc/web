import { cn } from 'cn';
import { buttonVariants } from '@zkpay/ui/components/button';
import { ArrowRightIcon, PlayIcon } from 'lucide-react';
import { DOCS_URL } from './links.ts';

const SIZE_CLASSES = 'w-full px-6 sm:w-auto';

export function Actions() {
  return (
    <p className="not-prose flex flex-wrap gap-3">
      <a href="/demo" className={cn(buttonVariants({ size: 'lg' }), SIZE_CLASSES, 'shadow-sm')}>
        <PlayIcon aria-hidden="true" className="size-4" />
        Try live demo
        <ArrowRightIcon aria-hidden="true" className="size-4" />
      </a>{' '}
      <a href={DOCS_URL} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), SIZE_CLASSES)}>
        Read the docs
      </a>
    </p>
  );
}
