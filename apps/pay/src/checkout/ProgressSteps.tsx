import { cn } from 'cn';
import { CheckIcon, LoaderCircleIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function ProgressSteps({ done }: { readonly done: number }) {
  const { steps: text } = useText();
  const capped = Math.min(done, 2);
  return (
    <div className="@container">
      <ol role="list" aria-label={text.label} className="grid grid-cols-1 gap-2 sm:gap-3 @min-[15rem]:grid-cols-2">
        {[text.seen, text.confirmed].map((label, index) => {
          const isDone = index < capped;
          const isCurrent = index === capped;
          return (
            <li
              key={label}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex min-w-0 gap-3 @min-[15rem]:flex-col @min-[15rem]:gap-2"
            >
              <span
                className={cn(
                  'w-1.5 shrink-0 rounded-full transition-colors duration-200 ease-out @min-[15rem]:h-2 @min-[15rem]:w-full',
                  isDone ? 'bg-success' : 'bg-border',
                  isCurrent && 'bg-success/40 motion-safe:animate-pulse',
                )}
              />
              <span className={cn('flex items-start gap-1.5 text-sm', !isDone && !isCurrent && 'text-muted-foreground')}>
                {isDone ? (
                  <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                ) : isCurrent ? (
                  <LoaderCircleIcon
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-primary motion-safe:animate-spin"
                  />
                ) : null}
                <span className="min-w-0">{label}</span>
                {isDone ? <span className="sr-only">({text.done})</span> : null}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
