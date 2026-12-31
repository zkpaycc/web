import { WholeAmounts } from '@zkpay/ui/payment/whole-amounts';
import { useEffect, useRef } from 'react';

interface PageHeadingProps {
  readonly takesFocus?: boolean;
  readonly children: string;
}

export function PageHeading({ takesFocus = false, children }: PageHeadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!takesFocus) return;
    const node = heading.current;
    node?.focus({ preventScroll: true });
    const rect = node?.getBoundingClientRect();
    if (rect !== undefined && rect.top < 0) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    }
  }, [takesFocus]);

  return (
    <h1
      ref={heading}
      tabIndex={takesFocus ? -1 : undefined}
      className="text-2xl font-semibold text-balance wrap-anywhere outline-none"
    >
      <WholeAmounts>{children}</WholeAmounts>
    </h1>
  );
}
