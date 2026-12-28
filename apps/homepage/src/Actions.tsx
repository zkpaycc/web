import { cn } from 'cn';
import { buttonVariants } from '@zkpay/ui/components/button';
import { ArrowRightIcon } from 'lucide-react';
import { CREATE_PAYMENT_URL, DOCS_URL } from './links.ts';

const SIZE_CLASSES = 'w-full px-6 sm:w-auto';

export function Actions() {
  return (
    <p className="not-prose flex flex-wrap gap-3">
      <a href={CREATE_PAYMENT_URL} className={cn(buttonVariants({ size: 'lg' }), SIZE_CLASSES, 'shadow-sm')}>
        Create a test payment
        <ArrowRightIcon aria-hidden="true" className="size-4" />
      </a>{' '}
      <a href={DOCS_URL} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), SIZE_CLASSES)}>
        Read the docs
      </a>
    </p>
  );
}
