import { buttonVariants } from '@zkpay/ui/components/button';
import { Link } from '@zkpay/ui/components/link';
import type { ReactNode } from 'react';
import { usePayEnvironment } from '../environment.ts';

interface RecordLinkProps {
  readonly id: string;
  readonly variant: 'outline' | 'ghost';
  readonly children: ReactNode;
}

export function RecordLink({ id, variant, children }: RecordLinkProps) {
  const { href } = usePayEnvironment();
  return (
    <Link href={href(`/x/${id}`)} className={buttonVariants({ variant })}>
      {children}
    </Link>
  );
}
