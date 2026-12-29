import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, type RenderedMarkdown } from '@zkpay/site';

export const CONTENT_DIR = path.join(import.meta.dirname, '../content');

/** The menu below the overview, in the order in which the pages follow each other. */
export const SECTIONS: readonly { readonly title: string; readonly slugs: readonly string[] }[] = [
  { title: 'Get started', slugs: ['quickstart', 'testing', 'go-live'] },
  {
    title: 'Accept payments',
    slugs: ['checkout-and-embed', 'payment-channels', 'amounts', 'destinations', 'integrations', 'agents'],
  },
  { title: 'Handle payments', slugs: ['payment-statuses', 'webhooks', 'verify-ids', 'recovery'] },
  { title: 'Reference', slugs: ['api-basics', 'errors', 'glossary'] },
];

export interface Guide extends RenderedMarkdown {
  readonly slug: string;
  readonly path: string;
  readonly section: string;
}

export function readGuides(): Guide[] {
  return SECTIONS.flatMap(({ title: section, slugs }) =>
    slugs.map((slug) => {
      const markdown = fs.readFileSync(path.join(CONTENT_DIR, `${slug}.md`), 'utf8');
      return { slug, path: `/${slug}`, section, ...renderMarkdown(markdown) };
    }),
  );
}
