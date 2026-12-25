import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, type RenderedMarkdown } from '@zkpay/site';

export const CONTENT_DIR = path.join(import.meta.dirname, '../content');

export interface Guide extends RenderedMarkdown {
  readonly slug: string;
  readonly path: string;
  readonly markdown: string;
}

/** Reads `<order>-<slug>.md` files. The first one is the site's front page. */
export function readGuides(): Guide[] {
  return fs
    .readdirSync(CONTENT_DIR)
    .sort()
    .map((file, index) => {
      const slug = /^\d+-([a-z-]+)\.md$/.exec(file)?.[1];
      if (slug === undefined) throw new Error(`Name the guide <order>-<slug>.md, not ${file}`);
      const markdown = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8');
      return { slug, path: index === 0 ? '/' : `/${slug}`, markdown, ...renderMarkdown(markdown) };
    });
}
