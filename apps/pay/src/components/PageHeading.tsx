import { useEffect, useRef, type ReactNode } from 'react';

interface PageHeadingProps {
  readonly takesFocus?: boolean;
  readonly children: ReactNode;
}

export function PageHeading({ takesFocus = false, children }: PageHeadingProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!takesFocus) return;
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [takesFocus]);

  return (
    <h1
      ref={heading}
      tabIndex={takesFocus ? -1 : undefined}
      className="text-2xl font-semibold text-balance wrap-anywhere outline-none"
    >
      {children}
    </h1>
  );
}
