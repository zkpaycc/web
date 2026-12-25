import type { ReactElement, ReactNode } from 'react';

export interface PageProps {
  readonly title: string;
  readonly intro?: ReactNode;
  /** The main thing to do here. It stands beside the title. */
  readonly action?: ReactNode;
  readonly children?: ReactNode;
}

export function Page({ title, intro, action, children }: PageProps): ReactElement {
  return (
    <section className="zk-card zk-stack">
      <title>{`${title} - zkpay dashboard`}</title>
      <div className="zk-page-header">
        <h1>{title}</h1>
        {action}
      </div>
      {intro === undefined ? null : <p className="zk-field__hint">{intro}</p>}
      {children}
    </section>
  );
}
