import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import { ArrowLeftIcon } from 'lucide-react';

interface BackLinkProps {
  readonly href: string;
  readonly children: string;
}

export function BackLink({ href, children }: BackLinkProps) {
  return (
    <Link href={href} className={buttonVariants({ variant: 'ghost', size: 'sm', className: '-ms-3 self-start' })}>
      <ArrowLeftIcon className="rtl:rotate-180" />
      {children}
    </Link>
  );
}
