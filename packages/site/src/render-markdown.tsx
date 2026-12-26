import { InfoIcon } from 'lucide-react';
import { Marked, Parser, TextRenderer, type Token, type Tokens } from 'marked';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { Breakable } from './breakable.tsx';
import { CodeBlock, isLanguage } from './code-block.tsx';
import { Heading } from './heading.tsx';
import { InlineCode } from './inline-code.tsx';
import { TextTable } from './text-table.tsx';

function plainText(tokens: Token[] = []): string {
  return new Parser().parseInline(tokens, new TextRenderer());
}

function block(element: ReactElement): string {
  return `${renderToStaticMarkup(element)}\n`;
}

function Html({ of: html }: { readonly of: string }) {
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
}

/** One for each page, because a table is named after the section it stands in. */
function createMarkdown(): Marked {
  let section = '';
  let isInTable = false;
  return new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        section = plainText(tokens);
        if (depth === 1) return `<h1>${html}</h1>\n`;
        if (depth > 3) throw new Error(`"${section}" is a heading below the third level`);
        return block(
          <Heading level={depth === 2 ? 2 : 3} title={section}>
            <Html of={html} />
          </Heading>,
        );
      },
      code({ text, lang }) {
        const language = lang || 'text';
        if (!isLanguage(language)) throw new Error(`There are no colours for code in "${language}"`);
        return block(<CodeBlock language={language}>{text}</CodeBlock>);
      },
      text({ text }) {
        return isInTable ? renderToStaticMarkup(<Breakable at={/(?<=\w\/)/}>{text}</Breakable>) : false;
      },
      codespan({ text }) {
        return renderToStaticMarkup(<InlineCode>{text}</InlineCode>);
      },
      blockquote({ tokens }) {
        return block(
          <Alert role="note" variant="info">
            <InfoIcon />
            <AlertDescription
              className="[&_p]:my-0"
              dangerouslySetInnerHTML={{ __html: this.parser.parse(tokens) }}
            />
          </Alert>,
        );
      },
      table({ header, rows }) {
        const htmlOf = ({ tokens }: Tokens.TableCell): ReactElement => <Html of={this.parser.parseInline(tokens)} />;
        isInTable = true;
        const table = block(
          <TextTable label={section} columns={header.map(htmlOf)}>
            {rows.map((cells, row) => (
              <TableRow key={row}>
                {cells.map((cell, column) => (
                  <TableCell key={column}>{htmlOf(cell)}</TableCell>
                ))}
              </TableRow>
            ))}
          </TextTable>,
        );
        isInTable = false;
        return table;
      },
    },
  });
}

export interface RenderedMarkdown {
  readonly title: string;
  readonly description: string;
  readonly markdown: string;
  readonly opening: string;
  readonly text: string;
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const marked = createMarkdown();
  const [heading, paragraph, ...text] = marked.lexer(markdown).filter(({ type }) => type !== 'space');
  if (heading?.type !== 'heading' || paragraph?.type !== 'paragraph') {
    throw new Error(`A page opens with a heading and a paragraph: "${markdown.slice(0, 60)}"`);
  }
  return {
    title: plainText(heading.tokens),
    description: plainText(paragraph.tokens),
    markdown,
    opening: marked.parser([heading, paragraph]),
    text: marked.parser(text),
  };
}
