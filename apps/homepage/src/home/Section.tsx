import type { ReactElement, ReactNode } from 'react';

interface SectionProps {
  readonly title: string;
  readonly lead: ReactNode;
  readonly children: ReactNode;
}

export function Section({ title, lead, children }: SectionProps): ReactElement {
  return (
    <section className="home-container home-section">
      <div className="home-section__head">
        <h2>{title}</h2>
        <p>{lead}</p>
      </div>
      <div className="home-section__body">{children}</div>
    </section>
  );
}
