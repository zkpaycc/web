import { cn } from 'cn';
import { buttonVariants } from '@zkpay/ui/components/button';
import { ArrowRightIcon } from 'lucide-react';

export function Actions() {
  return (
    <p className="not-prose flex justify-center">
      <a
        href="/demo"
        className={cn(buttonVariants({ size: 'lg' }), 'group/cta w-full px-6 shadow-surface sm:w-auto')}
      >
        Try the live demo
        <ArrowRightIcon
          aria-hidden="true"
          className="size-4 transition-transform duration-200 ease-out group-hover/cta:translate-x-0.5 rtl:group-hover/cta:-translate-x-0.5"
        />
      </a>
    </p>
  );
}
