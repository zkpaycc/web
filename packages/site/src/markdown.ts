import { Marked, Parser, Renderer, TextRenderer, type Token } from 'marked';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import TurndownService from 'turndown';
import { Code } from './code.ts';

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
      return `${renderToStaticMarkup(createElement(Code, { language: lang || 'text', children: text }))}\n`;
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
  readonly markdown: string;
  readonly html: string;
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const tokens = marked.lexer(markdown);
  const [heading, paragraph] = tokens.filter(({ type }) => type !== 'space');
  if (heading?.type !== 'heading' || paragraph?.type !== 'paragraph') {
    throw new Error(`A page opens with a heading and a paragraph: "${markdown.slice(0, 60)}"`);
  }
  return {
    title: plainText(heading.tokens),
    description: plainText(paragraph.tokens),
    markdown,
    html: marked.parser(tokens),
  };
}

function plainText(tokens: Token[] = []): string {
  return new Parser().parseInline(tokens, new TextRenderer());
}

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
})
  .remove(['button', 'input', 'label', 'legend', 'script', 'style'])
  .remove((node) => node.nodeName === 'svg')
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
  .addRule('rowGroup', { filter: ['tbody', 'thead'], replacement: (content) => content });

export function toMarkdown(html: string): string {
  return `${turndown.turndown(html).trim()}\n`;
}
