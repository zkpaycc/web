interface ChoiceBarProps {
  readonly name: string;
  readonly choices: readonly { readonly value: string; readonly label: string }[];
  readonly defaultValue: string;
}

/** Works without a script: what belongs to a choice shows and hides itself with `group-has` and `group-not-has`. */
export function ChoiceBar({ name, choices, defaultValue }: ChoiceBarProps) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl border bg-muted/70 p-1 dark:bg-background">
      {choices.map(({ value, label }) => (
        <label
          key={value}
          className="relative flex min-h-11 items-center justify-center rounded-lg border border-transparent px-2 text-center text-sm font-medium text-muted-foreground tabular-nums transition-[color,background-color,border-color,box-shadow] duration-200 ease-out select-none hover:text-foreground has-checked:border-border has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs contrast-more:has-checked:border-foreground sm:px-5 dark:has-checked:bg-accent forced-colors:has-checked:border-[Highlight] forced-colors:has-checked:bg-[Highlight] forced-colors:has-checked:text-[HighlightText] forced-colors:has-checked:forced-color-adjust-none"
        >
          <input
            type="radio"
            name={name}
            value={value}
            defaultChecked={value === defaultValue}
            className="absolute inset-0 cursor-pointer appearance-none rounded-lg"
          />
          {label}
        </label>
      ))}
    </div>
  );
}
