import fs from 'node:fs';
import path from 'node:path';
import { renderMarkdown, type RenderedMarkdown } from '@zkpay/site';

const APP_DIR = path.join(import.meta.dirname, '..');

function readContent(name: string): string {
  return fs.readFileSync(path.join(APP_DIR, 'content', `${name}.md`), 'utf8');
}

export function readPage(name: string): RenderedMarkdown {
  return renderMarkdown(readContent(name));
}

/** The entry of the FAQ for each question, heading included. */
export function readAnswers(questions: readonly string[]): RenderedMarkdown[] {
  const entries = readContent('faq').split(/^(?=##+ )/m);
  return questions.map((question) => {
    const entry = entries.find((candidate) => candidate.startsWith(`### ${question}\n`));
    if (entry === undefined) throw new Error(`content/faq.md has no "${question}"`);
    return renderMarkdown(entry);
  });
}

export function readSample(file: string): string {
  return fs.readFileSync(path.join(APP_DIR, 'samples', file), 'utf8');
}
