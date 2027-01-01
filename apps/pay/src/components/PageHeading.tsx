import { WholeAmounts } from '@zkpay/ui/payment/whole-amounts';
import { useEffect, useRef } from 'react';

interface PageHeadingProps {
  readonly takesFocus?: boolean;
  readonly scrollsIntoViewOn?: string | undefined;
  readonly children: string;
}

function scrollUpTo(heading: HTMLElement): void {
  if (heading.getBoundingClientRect().top >= 0) return;
  const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: 0, behavior: isReduced ? 'instant' : 'smooth' });
}

export function PageHeading({ takesFocus = false, scrollsIntoViewOn, children }: PageHeadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const node = heading.current;
    if (node === null) return;
    if (takesFocus) node.focus({ preventScroll: true });
    if (takesFocus || scrollsIntoViewOn !== undefined) scrollUpTo(node);
  }, [takesFocus, scrollsIntoViewOn]);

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
