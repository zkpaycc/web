import type { ReactElement } from 'react';
import { CodeText, CopyCodeButton, codeTitle, type Language } from './code-block.tsx';

export interface Sample {
  readonly language: Language;
  readonly code: string;
}

interface CodeTabsProps {
  /** Unique on its page, because the browser groups radio buttons by it. */
  readonly name: string;
  readonly samples: readonly Sample[];
}

/** The same step in several languages. It works without a script, and `rememberLanguage` keeps the choice. */
export function CodeTabs({ name, samples }: CodeTabsProps): ReactElement {
  return (
    <figure
      data-slot="code-block"
      data-tabs=""
      dir="ltr"
      className="not-prose rounded-xl border bg-card text-start text-card-foreground"
    >
      <figcaption className="flex items-center justify-between gap-2 border-b ps-1.5 pe-1">
        <div role="radiogroup" aria-label="Language" className="flex min-w-0 flex-wrap">
          {samples.map(({ language, code }, index) => (
            <label
              key={language}
              className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:text-foreground has-checked:text-foreground has-checked:after:absolute has-checked:after:inset-x-2.5 has-checked:after:-bottom-px has-checked:after:h-0.5 has-checked:after:bg-primary"
            >
              <input
                type="radio"
                name={name}
                value={language}
                defaultChecked={index === 0}
                className="absolute inset-0 cursor-pointer appearance-none rounded-md"
              />
              {codeTitle(language, code)}
            </label>
          ))}
        </div>
        <CopyCodeButton />
      </figcaption>
      {samples.map(({ language, code }) => (
        <div key={language} data-slot="code-panel">
          <CodeText language={language}>{code}</CodeText>
        </div>
      ))}
    </figure>
  );
}
