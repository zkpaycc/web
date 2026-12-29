/// <reference lib="dom" />
import TurndownService from 'turndown';

const turndown = new TurndownService({
  headingStyle: 'atx',
  codeBlockStyle: 'fenced',
  emDelimiter: '*',
})
  .remove(['button', 'figcaption', 'input', 'label', 'legend', 'nav', 'script', 'style'])
  .remove((node) => node.nodeName === 'svg')
  .addRule('picture', {
    filter: (node) => node.getAttribute('role') === 'img',
    replacement: (_, node) => (node.parentElement?.nodeName === 'A' ? (node.getAttribute('aria-label') ?? '') : ''),
  })
  .addRule('linkToItself', {
    filter: (node) => node.nodeName === 'A' && /^H[1-6]$/.test(node.parentNode?.nodeName ?? ''),
    replacement: (content) => content,
  })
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
