import type { ReactElement, ReactNode } from 'react';

export interface PageProps {
  readonly title: string;
  readonly intro?: ReactNode;
  readonly action?: ReactNode;
  readonly breadcrumb?: ReactNode;
  readonly children?: ReactNode;
}

export function Page({ title, intro, action, breadcrumb, children }: PageProps): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-6">
      <title>{`${title} - zkpay dashboard`}</title>
      <div className="flex flex-col gap-3">
        {breadcrumb === undefined ? null : <div className="text-sm">{breadcrumb}</div>}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-56 flex-col gap-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{title}</h1>
            {intro === undefined ? null : (
              <p className="max-w-2xl text-sm text-pretty text-muted-foreground">{intro}</p>
            )}
          </div>
          {action === undefined ? null : <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">{action}</div>}
        </div>
      </div>
      {children}
    </div>
  );
}
