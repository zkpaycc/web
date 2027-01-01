import { cn } from 'cn';
import { CheckIcon, LoaderCircleIcon } from 'lucide-react';
import { useText } from '../language.tsx';

interface ProgressStepsProps {
  readonly done: number;
  readonly fillsLast?: boolean;
}

export function ProgressSteps({ done, fillsLast = false }: ProgressStepsProps) {
  const { steps: text } = useText();
  return (
    <div className="@container">
      <ol role="list" aria-label={text.label} className="grid grid-cols-1 gap-2 sm:gap-3 @min-[15rem]:grid-cols-2">
        {[text.seen, text.confirmed].map((label, index) => {
          const isDone = index < done;
          const isCurrent = index === done;
          return (
            <li
              key={label}
              aria-current={isCurrent ? 'step' : undefined}
              className="flex min-w-0 gap-3 @min-[15rem]:flex-col @min-[15rem]:gap-2"
            >
              <span
                className={cn(
                  'w-1.5 shrink-0 overflow-hidden rounded-full @min-[15rem]:h-2 @min-[15rem]:w-full',
                  isCurrent ? 'bg-success/40 motion-safe:animate-pulse' : 'bg-border',
                )}
              >
                {isDone ? (
                  <span
                    className={cn(
                      'block size-full origin-left bg-success rtl:origin-right',
                      fillsLast && index === done - 1 && 'motion-safe:animate-fill',
                    )}
                  />
                ) : null}
              </span>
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
