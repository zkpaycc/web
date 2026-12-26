import { useId, type ReactNode } from 'react';
import { Checkbox } from '@zkpay/ui/components/checkbox';
import { Field, FieldContent, FieldDescription, FieldLabel } from '@zkpay/ui/components/field';

interface CheckboxFieldProps {
  readonly label: ReactNode;
  readonly hint?: ReactNode;
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
}

function CheckboxField({ label, hint, checked, onCheckedChange }: CheckboxFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <Field orientation="horizontal">
      <Checkbox
        id={id}
        aria-describedby={hint === undefined ? undefined : hintId}
        checked={checked}
        onCheckedChange={onCheckedChange}
      />
      <FieldContent>
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {hint === undefined ? null : <FieldDescription id={hintId}>{hint}</FieldDescription>}
      </FieldContent>
    </Field>
  );
}

export { CheckboxField };
