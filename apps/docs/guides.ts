import fs from 'node:fs';
import path from 'node:path';
import { Marked } from 'marked';
import type { Plugin } from 'vite';
import type { Guide } from './src/guide.ts';

export const CONTENT_DIR = path.join(import.meta.dirname, 'content');
const SITE_URL = 'https://docs.zkpay.cc';
const VIRTUAL_ID = 'virtual:guides';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;

export interface GuideSource extends Guide {
  readonly markdown: string;
}

function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const marked = new Marked({
  renderer: {
    heading({ tokens, depth, text }) {
      const tag = `h${String(depth)}`;
      return `<${tag} id="${headingId(text)}">${this.parser.parseInline(tokens)}</${tag}>\n`;
    },
  },
});

function matchOrThrow(text: string, pattern: RegExp, what: string): string {
  const value = pattern.exec(text)?.[1];
  if (value === undefined) throw new Error(`No ${what} in "${text.slice(0, 60)}"`);
  return value;
}

/** Reads `<order>-<slug>.md` files. The first one is the site's front page. */
export function readGuides(): GuideSource[] {
  return fs
    .readdirSync(CONTENT_DIR)
    .sort()
    .map((file, index) => {
      const slug = matchOrThrow(file, /^\d+-([a-z-]+)\.md$/, 'slug');
      const markdown = fs.readFileSync(path.join(CONTENT_DIR, file), 'utf8');
      return {
        slug,
        path: index === 0 ? '/' : `/${slug}`,
        title: matchOrThrow(markdown, /^# (.+)$/m, 'title'),
        html: marked.parse(markdown, { async: false }),
        markdown,
      };
    });
}

export function renderLlmsTxt(guides: readonly GuideSource[]): string {
  return [
    '# zkpay',
    '',
    '> zkpay is software for taking crypto payments. Your customer pays a contract that can only pay you, and zkpay never holds or controls the money.',
    '',
    '## Docs',
    '',
    ...guides.map((guide) => `- [${guide.title}](${SITE_URL}/${guide.slug}.md)`),
    '- [OpenAPI document](https://api.zkpay.cc/v2/openapi.json)',
    '',
  ].join('\n');
}

/** Serves the guides to the app as `virtual:guides`, and to machines as `/<slug>.md` and `/llms.txt`. */
export function guidesPlugin(): Plugin {
  return {
    name: 'zkpay-guides',
    resolveId: (id) => (id === VIRTUAL_ID ? RESOLVED_ID : null),
    load(id) {
      if (id !== RESOLVED_ID) return null;
      const guides: Guide[] = readGuides().map(({ slug, path: href, title, html }) => ({
        slug,
        path: href,
        title,
        html,
      }));
      return `export default ${JSON.stringify(guides)};`;
    },
    generateBundle() {
      const guides = readGuides();
      for (const guide of guides) {
        this.emitFile({ type: 'asset', fileName: `${guide.slug}.md`, source: guide.markdown });
      }
      this.emitFile({ type: 'asset', fileName: 'llms.txt', source: renderLlmsTxt(guides) });
    },
  };
}
