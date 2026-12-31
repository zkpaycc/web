import { cn } from 'cn';
import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import shell from 'highlight.js/lib/languages/bash';
import go from 'highlight.js/lib/languages/go';
import php from 'highlight.js/lib/languages/php';
import python from 'highlight.js/lib/languages/python';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import type { ComponentProps } from 'react';
import { CopyButton } from './copy-button.tsx';

/** A program that turns the page into Markdown reads the language from the class. */
const LANGUAGES = {
  go: { title: 'Go', syntax: go, className: 'language-go' },
  html: { title: 'HTML', syntax: xml, className: 'language-html' },
  json: { title: 'JSON', syntax: json, className: 'language-json' },
  php: { title: 'PHP', syntax: php, className: 'language-php' },
  python: { title: 'Python', syntax: python, className: 'language-python' },
  sh: { title: 'Shell', syntax: shell, className: 'language-sh' },
  text: { title: 'Text', syntax: plaintext, className: 'language-text' },
  ts: { title: 'TypeScript', syntax: typescript, className: 'language-ts' },
} as const;

export type Language = keyof typeof LANGUAGES;

for (const [name, { syntax }] of Object.entries(LANGUAGES)) hljs.registerLanguage(name, syntax);

export function isLanguage(name: string): name is Language {
  return Object.hasOwn(LANGUAGES, name);
}

export function codeTitle(language: Language, code: string): string {
  return language === 'sh' && code.startsWith('curl ') ? 'curl' : LANGUAGES[language].title;
}

interface CodeProps {
  readonly language: Language;
  readonly children: string;
}

export function CodeText({ language, children }: CodeProps) {
  return (
    <pre
      role="group"
      aria-label={codeTitle(language, children)}
      tabIndex={0}
      className={cn(
        'overflow-x-auto rounded-b-xl p-3 font-mono text-[0.8125rem]/relaxed sm:p-4',
        language === 'text' ? 'whitespace-pre-wrap' : 'scroll-shadow-x',
      )}
    >
      <code
        className={LANGUAGES[language].className}
        dangerouslySetInnerHTML={{ __html: hljs.highlight(`${children.trimEnd()}\n`, { language }).value }}
      />
    </pre>
  );
}

/** Code reads from the left, also on a page that the browser has translated into Arabic. */
export function CodeFrame(props: ComponentProps<'figure'>) {
  return (
    <figure
      data-slot="code-block"
      dir="ltr"
      className="not-prose rounded-xl border bg-card text-start text-card-foreground shadow-surface"
      {...props}
    />
  );
}

interface CodeBlockProps extends CodeProps {
  readonly title?: string;
}

export function CodeBlock({ language, title, children }: CodeBlockProps) {
  return (
    <CodeFrame>
      <figcaption className="flex min-h-11 items-center justify-between gap-3 rounded-t-xl border-b bg-muted/40 ps-3 pe-1 text-xs font-medium text-muted-foreground sm:ps-4">
        {title ?? codeTitle(language, children)}
        <CopyButton slot="copy-code" label="Copy" variant="ghost" />
      </figcaption>
      <CodeText language={language}>{children}</CodeText>
    </CodeFrame>
  );
}
