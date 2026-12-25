import { createElement, type ReactElement } from 'react';
import hljs from 'highlight.js/lib/core';
import json from 'highlight.js/lib/languages/json';
import plaintext from 'highlight.js/lib/languages/plaintext';
import shell from 'highlight.js/lib/languages/bash';
import typescript from 'highlight.js/lib/languages/typescript';

hljs.registerLanguage('json', json);
hljs.registerLanguage('sh', shell);
hljs.registerLanguage('text', plaintext);
hljs.registerLanguage('ts', typescript);

interface CodeProps {
  readonly language: string;
  readonly children: string;
}

export function Code({ language, children }: CodeProps): ReactElement {
  const { value } = hljs.highlight(`${children.trimEnd()}\n`, { language });
  const code = createElement('code', {
    className: `language-${language}`,
    dangerouslySetInnerHTML: { __html: value },
  });
  return createElement('div', { className: 'site-code' }, createElement('pre', { tabIndex: 0 }, code));
}
