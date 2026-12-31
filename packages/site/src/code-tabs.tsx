import type { ReactElement } from 'react';
import { CodeFrame, CodeText, codeTitle, type Language } from './code-block.tsx';
import { CopyButton } from './copy-button.tsx';

export interface Sample {
  readonly language: Language;
  readonly code: string;
}

interface CodeTabsProps {
  readonly groupName: string;
  readonly samples: readonly Sample[];
}

const TABS_IN_THE_STYLES = 5;

export function CodeTabs({ groupName, samples }: CodeTabsProps): ReactElement {
  if (samples.length > TABS_IN_THE_STYLES) {
    throw new Error(`site.css can switch between ${String(TABS_IN_THE_STYLES)} samples, not ${String(samples.length)}`);
  }
  return (
    <CodeFrame data-tabs="">
      <figcaption className="flex items-center justify-between gap-2 rounded-t-xl border-b bg-muted/40 ps-1.5 pe-1">
        <div role="radiogroup" aria-label="Language" className="flex min-w-0 flex-wrap">
          {samples.map(({ language, code }, index) => (
            <label
              key={language}
              className="relative flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-md px-2.5 text-xs font-medium text-muted-foreground transition-colors duration-150 ease-out hover:text-foreground has-checked:text-foreground has-checked:after:absolute has-checked:after:inset-x-2.5 has-checked:after:-bottom-px has-checked:after:h-0.5 has-checked:after:bg-primary"
            >
              <input
                type="radio"
                name={groupName}
                value={language}
                defaultChecked={index === 0}
                className="absolute inset-0 cursor-pointer appearance-none rounded-md"
              />
              {codeTitle(language, code)}
            </label>
          ))}
        </div>
        <CopyButton slot="copy-code" label="Copy" variant="ghost" />
      </figcaption>
      {samples.map(({ language, code }) => (
        <CodeText key={language} language={language}>
          {code}
        </CodeText>
      ))}
    </CodeFrame>
  );
}
