import { headingId } from '@zkpay/site/heading';
import type { PageCopy } from '@zkpay/site/page-copy';

export interface Passage {
  readonly href: string;
  readonly title: string;
  /** What the passage is a part of. */
  readonly page: string;
  readonly text: string;
}

export interface Hit extends Passage {
  readonly excerpt: string;
}

const MOST_HITS = 12;
const WORDS_BEFORE = 40;
const EXCERPT_LENGTH = 130;

function withoutMarkdown(markdown: string): string {
  return markdown
    .replace(/^```.*$|^> ?(?:\[!\w+\])?|^\|(?: ?-+ ?\|)+$/gm, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#+ |[`|]|\*+(?=\S)|(?<=\S)\*+/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function passagesOfPage({ path, title, section, markdown }: PageCopy): Passage[] {
  const [opening = '', ...parts] = markdown.split(/^(?=## )/m);
  return [
    { href: path, title, page: section, text: withoutMarkdown(opening.replace(/^# .*/, '')) },
    ...parts.map((part) => {
      const heading = withoutMarkdown(part.slice(0, part.indexOf('\n'))).replace(/^\d+\. /, '');
      return {
        href: `${path}#${headingId(heading)}`,
        title: heading,
        page: title,
        text: withoutMarkdown(part.slice(part.indexOf('\n'))),
      };
    }),
  ];
}

/** The parts of the pages that a search can lead to. */
export function passagesOf(copies: readonly PageCopy[]): Passage[] {
  return copies.flatMap(passagesOfPage);
}

function startOfWord(text: string, word: string): number {
  const escaped = word.replace(/[^a-z0-9]/g, '\\$&');
  return text.toLowerCase().search(new RegExp(`(?<![a-z0-9])${escaped}`));
}

/** Smaller is better. A passage without one of the words has no rank. */
function rankOf({ title, page, text }: Passage, words: readonly string[]): number | undefined {
  const has = (place: string) => (word: string): boolean => startOfWord(place, word) !== -1;
  if (!words.every(has(`${title} ${page} ${text}`))) return undefined;
  if (title.toLowerCase() === words.join(' ')) return 0;
  if (words.every(has(title))) return 1;
  return words.some(has(title)) || words.every(has(text)) ? 2 : 3;
}

function excerptOf(text: string, word: string): string {
  const hit = Math.max(0, startOfWord(text, word));
  const start = hit <= WORDS_BEFORE ? 0 : text.indexOf(' ', hit - WORDS_BEFORE) + 1;
  if (text.length <= start + EXCERPT_LENGTH) return `${start === 0 ? '' : '...'}${text.slice(start)}`;
  const end = text.lastIndexOf(' ', start + EXCERPT_LENGTH);
  return `${start === 0 ? '' : '...'}${text.slice(start, end)}...`;
}

export function findPassages(passages: readonly Passage[], query: string): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  return passages
    .map((passage) => ({ passage, rank: rankOf(passage, words) }))
    .filter((found): found is { passage: Passage; rank: number } => found.rank !== undefined)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, MOST_HITS)
    .map(({ passage }) => ({
      ...passage,
      excerpt: excerptOf(passage.text, words.find((word) => startOfWord(passage.text, word) !== -1) ?? ''),
    }));
}
