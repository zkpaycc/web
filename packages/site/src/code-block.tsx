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
import { CheckIcon, CopyIcon } from 'lucide-react';
import { buttonVariants } from '@zkpay/ui/components/button';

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

/** A request with curl is known by that name, and not as a shell script. */
export function codeTitle(language: Language, code: string): string {
  return language === 'sh' && code.startsWith('curl ') ? 'curl' : LANGUAGES[language].title;
}

/** `listenForCopies` makes it work. Without JavaScript nobody sees it. */
export function CopyCodeButton() {
  return (
    <button
      type="button"
      data-slot="copy-code"
      className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'group/copy noscript:hidden')}
    >
      <CopyIcon className="group-data-copied/copy:hidden" />
      <CheckIcon className="hidden text-success group-data-copied/copy:block" />
      <span>Copy</span>
    </button>
  );
}

interface CodeProps {
  readonly language: Language;
  readonly children: string;
}

/** The code itself. A shadow at its side says that a line goes on. */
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

interface CodeBlockProps extends CodeProps {
  /** Stands in the place of the language. */
  readonly title?: string;
}

/** Code reads from the left, also on a page that the browser has translated into Arabic. */
export function CodeBlock({ language, title, children }: CodeBlockProps) {
  return (
    <figure data-slot="code-block" dir="ltr" className="not-prose rounded-xl border bg-card text-start text-card-foreground">
      <figcaption className="flex min-h-11 items-center justify-between gap-3 border-b ps-3 pe-1 text-xs font-medium text-muted-foreground sm:ps-4">
        {title ?? codeTitle(language, children)}
        <CopyCodeButton />
      </figcaption>
      <CodeText language={language}>{children}</CodeText>
    </figure>
  );
}
