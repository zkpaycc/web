import type { ComponentProps, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Prose } from './prose.tsx';
import type { RenderedMarkdown } from './render-markdown.tsx';
import { Opening, TextPage, type Section } from './text-page.tsx';

/** Finds each `Heading` of the second level. */
function sectionsOf(html: string): Section[] {
  return Array.from(html.matchAll(/<h2 id="([^"]+)"[^>]*><a [^>]*>(.*?)<\/a><\/h2>/g), ([, id = '', title = '']) => ({
    id,
    title: <span dangerouslySetInnerHTML={{ __html: title }} />,
  }));
}

/** A page to read that lists the sections it finds in its own text. */
export function staticTextPage(opening: ReactElement, text: ReactElement): ReactElement {
  return (
    <TextPage opening={<Opening>{opening}</Opening>} sections={sectionsOf(renderToStaticMarkup(text))}>
      <Prose>{text}</Prose>
    </TextPage>
  );
}

type PageHead = Pick<ComponentProps<typeof TextPage>, 'actions' | 'eyebrow'>;

export function markdownPage(
  { opening, text }: Pick<RenderedMarkdown, 'text'> & Partial<Pick<RenderedMarkdown, 'opening'>>,
  head: PageHead = {},
): ReactElement {
  return (
    <TextPage
      {...head}
      opening={opening === undefined ? null : <Opening dangerouslySetInnerHTML={{ __html: opening }} />}
      sections={sectionsOf(text)}
    >
      <Prose dangerouslySetInnerHTML={{ __html: text }} />
    </TextPage>
  );
}
