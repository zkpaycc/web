import { Radio as RadioPrimitive } from '@base-ui/react/radio';
import { useId, type ReactNode } from 'react';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from '@zkpay/ui/components/field';
import { RadioGroup, RadioGroupItem } from '@zkpay/ui/components/radio-group';

const CHOICE_CLASSES =
  'w-full cursor-pointer rounded-lg border bg-card transition-[border-color,background-color,box-shadow] duration-200 ease-out hover:border-input has-data-checked:border-primary has-data-checked:bg-primary/5';

interface Choice<Value> {
  readonly value: Value;
  readonly label: ReactNode;
  readonly hint?: ReactNode;
}

interface ChoiceFieldProps<Value> {
  readonly label: ReactNode;
  readonly value: Value;
  readonly choices: readonly Choice<Value>[];
  readonly onValueChange: (value: Value) => void;
}

function ChoiceField<Value extends string>({ label, value, choices, onValueChange }: ChoiceFieldProps<Value>) {
  const id = useId();
  return (
    <Field>
      <FieldTitle id={id}>{label}</FieldTitle>
      <RadioGroup aria-labelledby={id} value={value} onValueChange={onValueChange}>
        {choices.map((choice) => (
          <FieldLabel key={choice.value} className={CHOICE_CLASSES}>
            <Field orientation="horizontal" className="p-3.5">
              <RadioGroupItem value={choice.value} />
              <FieldContent>
                <FieldTitle>{choice.label}</FieldTitle>
                {choice.hint !== undefined ? <FieldDescription>{choice.hint}</FieldDescription> : null}
              </FieldContent>
            </Field>
          </FieldLabel>
        ))}
      </RadioGroup>
    </Field>
  );
}

interface SegmentedFieldProps<Value> extends ChoiceFieldProps<Value> {
  readonly error?: ReactNode;
}

function SegmentedField<Value extends string | number>({
  label,
  value,
  choices,
  onValueChange,
  error,
}: SegmentedFieldProps<Value>) {
  const id = useId();
  return (
    <Field>
      <FieldTitle id={id}>{label}</FieldTitle>
      <RadioGroup
        aria-labelledby={id}
        value={value}
        onValueChange={onValueChange}
        className="auto-cols-fr grid-flow-col gap-1 rounded-xl border bg-muted p-1 dark:bg-background"
      >
        {choices.map((choice) => (
          <RadioPrimitive.Root
            key={choice.value}
            value={choice.value}
            className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-transparent px-2 text-center text-sm font-medium text-muted-foreground transition-[color,background-color,border-color,box-shadow] duration-200 ease-out select-none hover:text-foreground data-checked:border-border data-checked:bg-card data-checked:text-foreground data-checked:shadow-xs contrast-more:data-checked:border-foreground dark:data-checked:bg-accent forced-colors:data-checked:border-[Highlight] forced-colors:data-checked:bg-[Highlight] forced-colors:data-checked:text-[HighlightText] forced-colors:data-checked:forced-color-adjust-none"
          >
            {choice.label}
          </RadioPrimitive.Root>
        ))}
      </RadioGroup>
      {error !== undefined ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

export { ChoiceField, SegmentedField };
