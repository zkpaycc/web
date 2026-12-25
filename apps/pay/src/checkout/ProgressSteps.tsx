import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function ProgressSteps({ done }: { readonly done: number }) {
  const { steps: text } = useText();
  return (
    <div className="@container">
      <ol aria-label={text.label} className="grid grid-cols-1 gap-2 sm:gap-3 @min-[17.5rem]:grid-cols-3">
        {[text.seen, text.confirmed, text.sent].map((label, index) => {
          const isDone = index < done;
          return (
            <li
              key={label}
              aria-current={index === done ? 'step' : undefined}
              className="flex min-w-0 gap-3 @min-[17.5rem]:flex-col @min-[17.5rem]:gap-2"
            >
              <span
                className={cn(
                  'w-1.5 shrink-0 rounded-full @min-[17.5rem]:h-1.5 @min-[17.5rem]:w-full',
                  isDone ? 'bg-success' : 'bg-border',
                  index === done && 'bg-success/40 motion-safe:animate-pulse',
                )}
              />
              <span className={cn('flex items-start gap-1.5 text-sm', !isDone && 'text-muted-foreground')}>
                {isDone ? <CheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" /> : null}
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
