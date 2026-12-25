import { OctagonXIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';

interface StopScreenProps {
  readonly heading: string;
  readonly body: ReactNode;
  readonly children?: ReactNode;
}

/** Takes the place of a page that would be dangerous to act on. */
function StopScreen({ heading, body, children }: StopScreenProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <section
      role="alert"
      data-slot="stop-screen"
      className="flex flex-col items-start gap-4 rounded-2xl border border-destructive/40 bg-destructive-subtle p-5 contrast-more:border-destructive sm:p-8"
    >
      <OctagonXIcon aria-hidden="true" className="size-9 text-destructive" />
      <div className="flex flex-col gap-2">
        <h1 ref={headingRef} tabIndex={-1} className="text-2xl font-semibold text-balance outline-none">
          {heading}
        </h1>
        <p className="max-w-prose text-base text-pretty">{body}</p>
      </div>
      {children}
    </section>
  );
}

export { StopScreen };
