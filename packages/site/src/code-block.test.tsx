import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CodeBlock } from './code-block.tsx';
import { renderMarkdown } from './render-markdown.tsx';
import { toMarkdown } from './to-markdown.ts';

const SAMPLE = `const paid = '<yes>';`;

describe('CodeBlock', () => {
  const html = renderToStaticMarkup(<CodeBlock language="ts">{SAMPLE}</CodeBlock>);

  it('looks the same as code in a page of Markdown', () => {
    expect(renderMarkdown(`# Title\n\nText.\n\n\`\`\`ts\n${SAMPLE}\n\`\`\`\n`).text).toContain(html);
  });

  it('is only its code and the language in the Markdown copy', () => {
    expect(toMarkdown(html)).toBe(`\`\`\`ts\n${SAMPLE}\n\`\`\`\n`);
  });
});
