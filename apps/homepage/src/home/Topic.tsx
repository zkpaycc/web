import { STANDALONE_LINK_CLASSES } from '@zkpay/ui/components/link';
import type { ReactNode } from 'react';

export interface TopicProps {
  readonly title: string;
  readonly children: ReactNode;
  readonly link: { readonly href: string; readonly title: string };
}

export function Topic({ title, children, link }: TopicProps) {
  return (
    <div className="flex flex-col gap-3 text-pretty">
      <h3 className="text-xl font-semibold tracking-tight">{title}</h3>
      <p className="text-muted-foreground">{children}</p>
      <p>
        <a className={STANDALONE_LINK_CLASSES} href={link.href}>
          {link.title}
        </a>
      </p>
    </div>
  );
}
