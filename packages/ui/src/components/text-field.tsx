import { cn } from 'cn';
import { useId, type ComponentProps, type HTMLInputTypeAttribute, type ReactNode } from 'react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@zkpay/ui/components/field';
import { Input } from '@zkpay/ui/components/input';
import { Textarea } from '@zkpay/ui/components/textarea';

type TextKind = 'text' | 'code' | 'amount' | 'url' | 'email';

const INPUT_TYPES: Readonly<Partial<Record<TextKind, HTMLInputTypeAttribute>>> = { url: 'url', email: 'email' };

/** Keeps the browser from correcting, translating or mirroring what has to stay exactly as typed. */
const EXACT_TEXT = {
  dir: 'ltr',
  translate: 'no',
  spellCheck: false,
  autoCapitalize: 'off',
  autoCorrect: 'off',
  autoComplete: 'off',
} as const;

interface TextFieldProps
  extends Pick<
    ComponentProps<'input'>,
    'name' | 'placeholder' | 'disabled' | 'required' | 'maxLength' | 'autoComplete' | 'autoFocus' | 'className'
  > {
  readonly label: ReactNode;
  readonly value: string;
  readonly onValueChange: (value: string) => void;
  /** `code` is an address, id or hash. */
  readonly kind?: TextKind;
  readonly rows?: number;
  readonly hint?: ReactNode;
  readonly error?: ReactNode;
  /** Sits at the end of the field, such as the coin of an amount. */
  readonly suffix?: ReactNode;
}

function TextField({
  label,
  value,
  onValueChange,
  kind = 'text',
  rows,
  hint,
  error,
  suffix,
  className,
  ...props
}: TextFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const hasError = error !== undefined && error !== null;
  const control = {
    id,
    value,
    'aria-invalid': hasError || undefined,
    'aria-describedby': cn(hint !== undefined && hintId, hasError && errorId) || undefined,
    className: cn(
      (kind === 'code' || kind === 'amount') && 'font-mono placeholder:font-sans',
      suffix !== undefined && 'pe-20',
    ),
    onChange: (event: { readonly target: { readonly value: string } }) => {
      onValueChange(event.target.value);
    },
    ...(kind === 'text' ? {} : EXACT_TEXT),
    ...props,
  };

  return (
    <Field className={className}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      {rows === undefined ? (
        <div className="relative" dir={kind === 'text' ? undefined : EXACT_TEXT.dir}>
          <Input type={INPUT_TYPES[kind] ?? 'text'} inputMode={kind === 'amount' ? 'decimal' : undefined} {...control} />
          {suffix !== undefined ? (
            <span className="pointer-events-none absolute inset-y-0 inset-e-0 flex items-center pe-3 text-sm text-muted-foreground">
              {suffix}
            </span>
          ) : null}
        </div>
      ) : (
        <Textarea rows={rows} {...control} />
      )}
      {hint !== undefined ? <FieldDescription id={hintId}>{hint}</FieldDescription> : null}
      {hasError ? <FieldError id={errorId}>{error}</FieldError> : null}
    </Field>
  );
}

export { TextField };
