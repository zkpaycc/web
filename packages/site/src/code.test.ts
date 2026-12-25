import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Code } from './code.ts';
import { renderMarkdown, toMarkdown } from './markdown.ts';

const SAMPLE = `const paid = '<yes>';`;

describe('Code', () => {
  const html = renderToStaticMarkup(createElement(Code, { language: 'ts', children: SAMPLE }));

  it('looks the same as code in a page of Markdown', () => {
    expect(renderMarkdown(`# Title\n\nText.\n\n\`\`\`ts\n${SAMPLE}\n\`\`\`\n`).html).toContain(html);
  });

  it('keeps its language in the Markdown copy', () => {
    expect(toMarkdown(html)).toBe(`\`\`\`ts\n${SAMPLE}\n\`\`\`\n`);
  });
});
