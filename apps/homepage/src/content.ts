import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, type RenderedMarkdown } from '@zkpay/site';

const APP_DIR = path.join(import.meta.dirname, '..');

export interface Entry {
  readonly title: string;
  readonly html: string;
}

export interface ContentSection extends Entry {
  readonly entries: readonly Entry[];
}

function readContent(name: string): string {
  return fs.readFileSync(path.join(APP_DIR, 'content', `${name}.md`), 'utf8');
}

export function readPage(name: string): RenderedMarkdown {
  return renderMarkdown(readContent(name));
}

function toEntry(markdown: string): Entry {
  const [heading = '', ...rest] = markdown.trim().split('\n');
  if (rest.length === 0) return { title: heading.replace(/^#+ /, ''), html: '' };
  const { title, lead, text } = renderMarkdown(markdown);
  return { title, html: `${lead}${text}` };
}

export function readSections(name: string): ContentSection[] {
  const [, ...sections] = readContent(name).split(/^(?=## )/m);
  return sections.map((section) => {
    const [opening = '', ...entries] = section.split(/^(?=### )/m);
    return { ...toEntry(opening), entries: entries.map(toEntry) };
  });
}

function findByTitle<T extends Entry>(entries: readonly T[], title: string, name: string): T {
  const entry = entries.find((candidate) => candidate.title === title);
  if (entry === undefined) throw new Error(`content/${name}.md has no "${title}"`);
  return entry;
}

export function readSection(name: string, title: string): ContentSection {
  return findByTitle(readSections(name), title, name);
}

export function readAnswers(questions: readonly string[]): Entry[] {
  const answers = readSections('faq').flatMap(({ entries }) => entries);
  return questions.map((question) => findByTitle(answers, question, 'faq'));
}
