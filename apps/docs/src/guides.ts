import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, type RenderedMarkdown } from '@zkpay/site';
import { CHECKOUT_BROWSER_SCRIPT, RECOVER_CLI } from '@zkpay/ui/lib/sdk-release';

export const CONTENT_DIR = path.join(import.meta.dirname, '../content');

const GUIDE_TOKENS: Readonly<Record<string, string>> = {
  CHECKOUT_BROWSER_SCRIPT,
  RECOVER_CLI,
};

export function expandGuideTokens(markdown: string, slug: string): string {
  return markdown.replace(/\{\{([A-Z0-9_]+)\}\}/g, (match) => {
    const name = match.slice(2, -2);
    const value = GUIDE_TOKENS[name];
    if (value === undefined) {
      throw new Error(`Unknown template token "${match}" in ${slug}.md`);
    }
    return value;
  });
}

export const MENU_SECTIONS: readonly { readonly title: string; readonly slugs: readonly string[] }[] = [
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
  return MENU_SECTIONS.flatMap(({ title: section, slugs }) =>
    slugs.map((slug) => {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, `${slug}.md`), 'utf8');
      const markdown = expandGuideTokens(raw, slug);
      return { slug, path: `/${slug}`, section, ...renderMarkdown(markdown) };
    }),
  );
}
