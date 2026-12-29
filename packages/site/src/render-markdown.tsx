import { InfoIcon, LightbulbIcon, TriangleAlertIcon } from 'lucide-react';
import { Lexer, Marked, Parser, TextRenderer, type Token, type Tokens } from 'marked';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { Breakable } from './breakable.tsx';
import { CodeBlock, isLanguage, type Language } from './code-block.tsx';
import { CodeTabs, type Sample } from './code-tabs.tsx';
import { Heading, STEP_NUMBER } from './heading.tsx';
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

function languageOf({ lang }: Tokens.Code): Language {
  const language = lang || 'text';
  if (!isLanguage(language)) throw new Error(`There are no colours for code in "${language}"`);
  return language;
}

const NOTES = {
  NOTE: { label: 'Note', variant: 'info', Icon: InfoIcon },
  TIP: { label: 'Tip', variant: 'success', Icon: LightbulbIcon },
  WARNING: { label: 'Warning', variant: 'warning', Icon: TriangleAlertIcon },
} as const;

function readNote(quote: string) {
  const [marker = '', kind = 'NOTE'] = /^\[!(\w+)\]\n/.exec(quote) ?? [];
  if (!Object.hasOwn(NOTES, kind)) throw new Error(`There is no note of the kind "${kind}"`);
  return { ...NOTES[kind as keyof typeof NOTES], text: quote.slice(marker.length) };
}

const MOST_COLUMNS_ON_A_PHONE = 2;

const isOnlyLink = ({ tokens }: Tokens.TableCell): boolean => tokens.length === 1 && tokens[0]?.type === 'link';

function isSection(token: Token): token is Tokens.Heading {
  return token.type === 'heading' && token['depth'] === 2;
}

function stepNumberOf({ depth, tokens }: Tokens.Heading): string | undefined {
  return depth === 2 ? STEP_NUMBER.exec(plainText(tokens))?.[1] : undefined;
}

/** One for each page, because a table is named after the section it stands in. */
function createMarkdown(): Marked {
  let section = '';
  let isInTable = false;
  return new Marked({
    renderer: {
      heading(heading) {
        const { tokens, depth } = heading;
        const stepNumber = stepNumberOf(heading);
        const withoutNumber = (text: string): string => (stepNumber === undefined ? text : text.replace(STEP_NUMBER, ''));
        const html = withoutNumber(this.parser.parseInline(tokens));
        section = withoutNumber(plainText(tokens));
        if (depth === 1) return `<h1>${html}</h1>\n`;
        if (depth > 3) throw new Error(`"${section}" is a heading below the third level`);
        return block(
          <Heading level={depth === 2 ? 2 : 3} title={section} stepNumber={stepNumber}>
            <Html of={html} />
          </Heading>,
        );
      },
      code(token) {
        return block(<CodeBlock language={languageOf(token)}>{token.text}</CodeBlock>);
      },
      text({ text }) {
        return isInTable ? renderToStaticMarkup(<Breakable at={/(?<=\w\/)/}>{text}</Breakable>) : false;
      },
      codespan({ text }) {
        return renderToStaticMarkup(<InlineCode>{text}</InlineCode>);
      },
      blockquote({ text: quote }) {
        const { label, variant, Icon, text } = readNote(quote);
        return block(
          <Alert role="note" aria-label={label} variant={variant}>
            <Icon />
            <AlertDescription
              className="[&_p]:my-0"
              dangerouslySetInnerHTML={{ __html: this.parser.parse(new Lexer().lex(text)) }}
            />
          </Alert>,
        );
      },
      table({ header, rows }) {
        const htmlOf = ({ tokens }: Tokens.TableCell): ReactElement => <Html of={this.parser.parseInline(tokens)} />;
        const stacks = header.length > MOST_COLUMNS_ON_A_PHONE;
        const labels = header.map(({ tokens }) => (stacks ? plainText(tokens) : undefined));
        isInTable = true;
        const table = block(
          <TextTable label={section} columns={header.map(htmlOf)} stacks={stacks}>
            {rows.map((cells, row) => (
              <TableRow key={row}>
                {cells.map((cell, column) => (
                  <TableCell key={column} data-label={labels[column]} data-link={isOnlyLink(cell) ? '' : undefined}>
                    {htmlOf(cell)}
                  </TableCell>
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

function isCode(token: Token): token is Tokens.Code {
  return token.type === 'code';
}

function samplesAt(tokens: readonly Token[], start: number): Sample[] {
  const end = tokens.findIndex((token, index) => index >= start && !isCode(token));
  const samples = tokens
    .slice(start, end === -1 ? undefined : end)
    .filter(isCode)
    .map((token) => ({ language: languageOf(token), code: token.text }));
  const isChoice = new Set(samples.map(({ language }) => language)).size === samples.length;
  return isChoice ? samples : samples.slice(0, 1);
}

function renderText(marked: Marked, tokens: readonly Token[]): string {
  let html = '';
  let isInStep = false;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] as Token;
    if (isSection(token)) {
      if (isInStep) html += '</div>\n';
      isInStep = stepNumberOf(token) !== undefined;
      if (isInStep) html += '<div data-slot="step">\n';
    }
    const samples = samplesAt(tokens, index);
    if (samples.length > 1) {
      html += block(<CodeTabs groupName={`sample-${String(index)}`} samples={samples} />);
      index += samples.length - 1;
    } else {
      html += marked.parser([token]);
    }
  }
  return isInStep ? `${html}</div>\n` : html;
}

export interface RenderedMarkdown {
  readonly title: string;
  readonly description: string;
  readonly markdown: string;
  readonly opening: string;
  readonly text: string;
  readonly belowTitle: string;
}

export function renderMarkdown(markdown: string): RenderedMarkdown {
  const marked = createMarkdown();
  const [heading, paragraph, ...text] = marked.lexer(markdown).filter(({ type }) => type !== 'space');
  if (heading?.type !== 'heading' || paragraph?.type !== 'paragraph') {
    throw new Error(`A page opens with a heading and a paragraph: "${markdown.slice(0, 60)}"`);
  }
  const sections = renderText(marked, text);
  return {
    title: plainText(heading.tokens),
    description: plainText(paragraph.tokens),
    markdown,
    opening: marked.parser([heading, paragraph]),
    text: sections,
    belowTitle: `${marked.parser([paragraph])}${sections}`,
  };
}
