import { cn } from 'cn';
import { CheckIcon } from 'lucide-react';
import { useText } from '../language.tsx';

export function ProgressSteps({ done }: { readonly done: number }) {
  const { steps: text } = useText();
  return (
    <ol aria-label={text.label} className="grid grid-cols-3 gap-2 sm:gap-3">
      {[text.seen, text.confirmed, text.sent].map((label, index) => {
        const isDone = index < done;
        return (
          <li key={label} aria-current={index === done ? 'step' : undefined} className="flex min-w-0 flex-col gap-2">
            <span
              className={cn(
                'h-1.5 rounded-full',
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
  );
}
