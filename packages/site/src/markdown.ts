import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import shell from 'highlight.js/lib/languages/bash';
import typescript from 'highlight.js/lib/languages/typescript';
import { Marked, Parser, Renderer, TextRenderer, type Tokens } from 'marked';
import TurndownService from 'turndown';

hljs.registerLanguage('json', json);
hljs.registerLanguage('sh', shell);
hljs.registerLanguage('text', plaintext);
hljs.registerLanguage('ts', typescript);

export function highlight(code: string, language: string): string {
  return hljs.highlight(code, { language }).value;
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
    code({ text, lang }) {
      const language = lang || 'text';
      const code = `<code class="language-${language}">${highlight(text, language)}\n</code>`;
      return `<div class="site-code"><pre tabindex="0">${code}</pre></div>\n`;
    },
    table(token) {
      const table = new Renderer();
      table.parser = this.parser;
      const html = table.table(token).replace('<table>', '<table class="zk-table">');
      return `<div class="zk-table-wrap" role="group" aria-label="Table" tabindex="0">${html}</div>\n`;
    },
  },
});

export interface RenderedMarkdown {
  readonly title: string;
  readonly description: string;
  readonly html: string;
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const tokens = marked.lexer(markdown);
  const [heading, paragraph] = tokens.filter(({ type }) => type !== 'space');
  if (heading?.type !== 'heading' || paragraph?.type !== 'paragraph') {
    throw new Error(`A page opens with a heading and a paragraph: "${markdown.slice(0, 60)}"`);
  }
  return {
    title: plainText(heading as Tokens.Heading),
    description: plainText(paragraph as Tokens.Paragraph),
    html: marked.parser(tokens),
  };
}

function plainText({ tokens }: Tokens.Heading | Tokens.Paragraph): string {
  return new Parser().parseInline(tokens, new TextRenderer());
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
})
  .remove(['button', 'input', 'label', 'script', 'style'])
  .addRule('drawing', { filter: (node) => node.nodeName.toLowerCase() === 'svg', replacement: () => '' })
  .addRule('listItem', {
    filter: 'li',
    replacement: (content, node) => {
      const parent = node.parentElement;
      const marker =
        parent?.nodeName === 'OL' ? `${String(Array.from(parent.children).indexOf(node) + 1)}.` : '-';
      const text = content.trim().replace(/\n(?!\n)/g, `\n${' '.repeat(marker.length + 1)}`);
      return `${marker} ${text}\n`;
    },
  })
  .addRule('cell', {
    filter: ['td', 'th'],
    replacement: (content) => ` ${content.trim().replace(/\s*\n\s*/g, ' ').replaceAll('|', '\\|')} |`,
  })
  .addRule('row', {
    filter: 'tr',
    replacement: (content, node) => {
      const row = `|${content}\n`;
      return node.parentNode?.nodeName === 'THEAD'
        ? `${row}|${' --- |'.repeat(node.children.length)}\n`
        : row;
    },
  })
  .addRule('rowGroup', { filter: ['tbody', 'thead'], replacement: (content) => content })
  .addRule('table', { filter: 'table', replacement: (content) => `\n\n${content.trim()}\n\n` });

export function toMarkdown(html: string): string {
  return `${turndown.turndown(html).trim()}\n`;
}
