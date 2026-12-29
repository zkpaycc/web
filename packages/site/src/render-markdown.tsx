import { InfoIcon, LightbulbIcon, TriangleAlertIcon } from 'lucide-react';
import { Lexer, Marked, Parser, TextRenderer, type Token, type Tokens } from 'marked';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Alert, AlertDescription } from '@zkpay/ui/components/alert';
import { TableCell, TableRow } from '@zkpay/ui/components/table';
import { Breakable } from './breakable.tsx';
import { CodeBlock, isLanguage, type Language } from './code-block.tsx';
import { CodeTabs, type Sample } from './code-tabs.tsx';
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

/** Written the way GitHub does it: `> [!WARNING]` on a line of its own. A plain quote is a note. */
function readNote(quote: string) {
  const [marker = '', kind = 'NOTE'] = /^\[!(\w+)\]\n/.exec(quote) ?? [];
  if (!Object.hasOwn(NOTES, kind)) throw new Error(`There is no note of the kind "${kind}"`);
  return { ...NOTES[kind as keyof typeof NOTES], text: quote.slice(marker.length) };
}

const MOST_COLUMNS_ON_A_PHONE = 2;

const isOnlyLink = ({ tokens }: Tokens.TableCell): boolean => tokens.length === 1 && tokens[0]?.type === 'link';

const STEP = /^(\d+)\. /;

/** One for each page, because a table is named after the section it stands in. */
function createMarkdown(): Marked {
  let section = '';
  let isInTable = false;
  return new Marked({
    renderer: {
      heading({ tokens, depth }) {
        const step = depth === 2 ? STEP.exec(plainText(tokens))?.[1] : undefined;
        const withoutNumber = (text: string): string => (step === undefined ? text : text.replace(STEP, ''));
        const html = withoutNumber(this.parser.parseInline(tokens));
        section = withoutNumber(plainText(tokens));
        if (depth === 1) return `<h1>${html}</h1>\n`;
        if (depth > 3) throw new Error(`"${section}" is a heading below the third level`);
        return block(
          <Heading level={depth === 2 ? 2 : 3} title={section} step={step}>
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

function isCode(token: Token | undefined): token is Tokens.Code {
  return token?.type === 'code';
}

/** Samples that follow each other say the same in several languages. */
function samplesAt(tokens: readonly Token[], start: number): Sample[] {
  const end = tokens.findIndex((token, index) => index >= start && !isCode(token));
  const samples = tokens
    .slice(start, end === -1 ? undefined : end)
    .filter(isCode)
    .map((token) => ({ language: languageOf(token), code: token.text }));
  const isChoice = new Set(samples.map(({ language }) => language)).size === samples.length;
  return isChoice ? samples : samples.slice(0, 1);
}

function isStep(token: Token): boolean {
  return token.type === 'heading' && token['depth'] === 2 && STEP.test(token.raw.replace(/^#+ /, ''));
}

/** The text of a page, with its samples in tabs and its numbered sections drawn as steps. */
function renderText(marked: Marked, tokens: readonly Token[]): string {
  let html = '';
  let isInStep = false;
  let choices = 0;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] as Token;
    if (token.type === 'heading' && token['depth'] === 2) {
      if (isInStep) html += '</div>\n';
      isInStep = isStep(token);
      if (isInStep) html += '<div data-slot="step">\n';
    }
    const samples = samplesAt(tokens, index);
    if (samples.length > 1) {
      choices += 1;
      html += block(<CodeTabs name={`sample-${String(choices)}`} samples={samples} />);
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
    text: renderText(marked, text),
  };
}
